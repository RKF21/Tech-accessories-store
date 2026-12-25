import "./setup";

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import { changeFulfillment } from "../../src/lib/admin-orders";
import { MAX_EMAIL_ATTEMPTS, flushEmailOutbox } from "../../src/lib/email-outbox";
import { placeOrder } from "../../src/lib/place-order";
import { prisma } from "../../src/lib/prisma";
import { settleSimulatedPayment } from "../../src/lib/simulated-payment";
import { createFixtures } from "./fixtures";

const fx = createFixtures();
let admin: { id: string; email: string };

before(async () => {
  await fx.setup();
  const id = await fx.createUser("p6-admin", { role: "ADMIN" });
  admin = { id, email: `${id}@example.test` };
});
after(() => fx.cleanup());

type SentMail = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  idempotencyKey?: string;
};
const recorder = () => {
  const sent: SentMail[] = [];
  return { sent, sender: async (mail: SentMail) => void sent.push(mail) };
};

async function codOrder(name: string, recipientName?: string) {
  const buyer = await fx.createUser(`${name}-buyer`);
  const productId = await fx.createProduct(`${name}-product`, 5);
  await fx.fillCart(buyer, productId, 1);
  const placed = await placeOrder(
    buyer,
    fx.checkoutInput(recipientName ? { recipientName } : {}),
  );
  return { buyer, orderId: placed.id, email: `${buyer}@example.test` };
}

const outbox = (orderId: string) =>
  prisma.emailOutbox.findMany({ where: { orderId }, orderBy: { createdAt: "asc" } });

describe("order emails", () => {
  test("a cash-on-delivery order queues exactly one confirmation", async () => {
    const { orderId, email } = await codOrder("mail-cod");
    const rows = await outbox(orderId);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].kind, "ORDER_CONFIRMED");
    assert.equal(rows[0].toEmail, email);
    assert.equal(rows[0].status, "PENDING");
  });

  test("flushing sends once, marks it sent, and never sends it again", async () => {
    const { orderId, email } = await codOrder("mail-flush");
    const { sent, sender } = recorder();

    await flushEmailOutbox({ sender });
    const mine = sent.filter((m) => m.to === email);
    assert.equal(mine.length, 1);
    assert.match(mine[0].subject, /received your order/i);
    assert.ok(mine[0].idempotencyKey?.startsWith("outbox-"));
    assert.equal((await outbox(orderId))[0].status, "SENT");

    await flushEmailOutbox({ sender });
    assert.equal(
      sent.filter((m) => m.to === email).length,
      1,
      "no duplicate on a second flush",
    );
  });

  test("the email is rendered from stored order data with customer text escaped", async () => {
    const { email } = await codOrder("mail-escape", "<script>alert(1)</script>");
    const { sent, sender } = recorder();
    await flushEmailOutbox({ sender });
    const mail = sent.find((m) => m.to === email);
    assert.ok(mail?.html && !mail.html.includes("<script>alert(1)</script>"));
    assert.match(mail.text, /NX-/);
  });

  test("two workers flushing at once send the email only once", async () => {
    const { email } = await codOrder("mail-race");
    const { sent, sender } = recorder();
    await Promise.all([flushEmailOutbox({ sender }), flushEmailOutbox({ sender })]);
    assert.equal(sent.filter((m) => m.to === email).length, 1);
  });

  test("a failed send is retried with back-off and gives up after the limit", async () => {
    const { orderId, email } = await codOrder("mail-fail");
    const failing = async (mail: SentMail) => {
      if (mail.to === email) throw new Error("403: testing domain restriction");
    };

    await flushEmailOutbox({ sender: failing });
    let row = (await outbox(orderId))[0];
    assert.equal(row.status, "PENDING");
    assert.equal(row.attempts, 1);
    assert.match(row.lastError ?? "", /testing domain/);

    // Immediately after a failure it is not retried (back-off).
    await flushEmailOutbox({ sender: failing });
    assert.equal((await outbox(orderId))[0].attempts, 1);

    for (let attempt = 2; attempt <= MAX_EMAIL_ATTEMPTS; attempt++) {
      await prisma.emailOutbox.update({
        where: { id: row.id },
        data: { updatedAt: new Date(Date.now() - 60 * 60_000) },
      });
      await flushEmailOutbox({ sender: failing });
    }
    row = (await outbox(orderId))[0];
    assert.equal(row.status, "FAILED");
    assert.equal(row.attempts, MAX_EMAIL_ATTEMPTS);
  });

  test("shipping, delivery and cancellation each queue one email; other steps queue none", async () => {
    const { orderId } = await codOrder("mail-flow");
    const move = (to: Parameters<typeof changeFulfillment>[1]["to"]) =>
      changeFulfillment(admin, { orderId, to, note: "" });

    await move("PROCESSING");
    assert.equal((await outbox(orderId)).length, 1, "processing sends nothing");
    await move("SHIPPED");
    await move("DELIVERED");
    assert.deepEqual((await outbox(orderId)).map((r) => r.kind).sort(), [
      "ORDER_CONFIRMED",
      "ORDER_DELIVERED",
      "ORDER_SHIPPED",
    ]);

    const cancelled = await codOrder("mail-cancel");
    await changeFulfillment(admin, {
      orderId: cancelled.orderId,
      to: "CANCELLED",
      note: "Out of stock",
    });
    assert.ok(
      (await outbox(cancelled.orderId)).some((r) => r.kind === "ORDER_CANCELLED"),
    );
  });

  test("online payment confirms by email only when the payment succeeds", async () => {
    const buyer = await fx.createUser("mail-online-buyer");
    const productId = await fx.createProduct("mail-online-product", 5);
    await fx.fillCart(buyer, productId, 1);
    const placed = await placeOrder(
      buyer,
      fx.checkoutInput({ paymentMethod: "SIMULATED_ONLINE" }),
    );
    assert.equal(
      (await outbox(placed.id)).length,
      0,
      "no email while payment is pending",
    );

    await settleSimulatedPayment(buyer, {
      orderId: placed.id,
      outcome: "failure",
      requestKey: crypto.randomUUID(),
    });
    assert.equal((await outbox(placed.id)).length, 0, "no email after a failed payment");

    await settleSimulatedPayment(buyer, {
      orderId: placed.id,
      outcome: "success",
      requestKey: crypto.randomUUID(),
    });
    assert.deepEqual(
      (await outbox(placed.id)).map((r) => r.kind),
      ["ORDER_CONFIRMED"],
    );
  });
});

describe("database hardening", () => {
  test("every public table has row level security enabled", async () => {
    const unprotected = await prisma.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity`;
    assert.deepEqual(
      unprotected.map((t) => t.tablename),
      [],
      "add the new table to a migration that runs ALTER TABLE … ENABLE ROW LEVEL SECURITY",
    );
  });
});
