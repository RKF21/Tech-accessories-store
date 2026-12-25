import { createServer, type Server } from "node:http";

type Session = {
  amount: string;
  success: string;
  fail: string;
  cancel: string;
  ipn: string;
  paid: boolean;
};

const form = (action: string, fields: Record<string, string>) =>
  `<form method="post" action="${action}">${Object.entries(fields)
    .map(([k, v]) => `<input type="hidden" name="${k}" value="${v}">`)
    .join("")}`;

/**
 * A stand-in for SSLCOMMERZ's sandbox, used only by browser tests. It speaks
 * the same three endpoints (session, payment page, validation) and behaves like
 * the real flow: after "paying" it calls our IPN URL server-to-server AND sends
 * the browser back to our success URL.
 */
export function startFakeSslcommerz(port: number): Promise<Server> {
  const sessions = new Map<string, Session>();
  const origin = `http://localhost:${port}`;

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", origin);
    const body = await new Promise<string>((resolve) => {
      let data = "";
      req.on("data", (chunk) => (data += chunk));
      req.on("end", () => resolve(data));
    });
    const send = (status: number, type: string, content: string) => {
      res.writeHead(status, { "Content-Type": type });
      res.end(content);
    };
    const json = (data: unknown) => send(200, "application/json", JSON.stringify(data));

    if (url.pathname === "/gwprocess/v4/api.php" && req.method === "POST") {
      const p = new URLSearchParams(body);
      const tranId = p.get("tran_id") ?? "";
      sessions.set(tranId, {
        amount: p.get("total_amount") ?? "0",
        success: p.get("success_url") ?? "",
        fail: p.get("fail_url") ?? "",
        cancel: p.get("cancel_url") ?? "",
        ipn: p.get("ipn_url") ?? "",
        paid: false,
      });
      return json({
        status: "SUCCESS",
        GatewayPageURL: `${origin}/pay/${tranId}`,
        sessionkey: "fake",
      });
    }

    if (url.pathname.startsWith("/pay/")) {
      const tranId = decodeURIComponent(url.pathname.slice(5));
      const s = sessions.get(tranId);
      if (!s) return send(404, "text/plain", "unknown session");
      return send(
        200,
        "text/html",
        `<!doctype html><html lang="en"><head><title>Fake SSLCOMMERZ</title></head><body>
        <h1>Fake SSLCOMMERZ sandbox</h1><p>Amount: ${s.amount} BDT</p>
        <form method="post" action="/confirm/${encodeURIComponent(tranId)}"><button>Pay now (test)</button></form>
        ${form(s.fail, { tran_id: tranId, status: "FAILED" })}<button>Fail payment</button></form>
        ${form(s.cancel, { tran_id: tranId, status: "CANCELLED" })}<button>Cancel payment</button></form>
        </body></html>`,
      );
    }

    if (url.pathname.startsWith("/confirm/") && req.method === "POST") {
      const tranId = decodeURIComponent(url.pathname.slice(9));
      const s = sessions.get(tranId);
      if (!s) return send(404, "text/plain", "unknown session");
      s.paid = true;
      const fields = {
        tran_id: tranId,
        val_id: `VAL-${tranId}`,
        status: "VALID",
        amount: s.amount,
      };
      // Server-to-server notification, as the real gateway sends it.
      await fetch(s.ipn, { method: "POST", body: new URLSearchParams(fields) }).catch(
        () => undefined,
      );
      // And the customer's browser goes back to the store.
      return send(
        200,
        "text/html",
        `<!doctype html><body>${form(s.success, fields)}</form><script>document.forms[0].submit()</script></body>`,
      );
    }

    if (url.pathname === "/validator/api/validationserverAPI.php") {
      const valId = url.searchParams.get("val_id") ?? "";
      const tranId = valId.startsWith("VAL-") ? valId.slice(4) : "";
      const s = sessions.get(tranId);
      if (!s?.paid) return json({ status: "INVALID_TRANSACTION" });
      return json({
        status: "VALID",
        tran_id: tranId,
        val_id: valId,
        amount: s.amount,
        currency_type: "BDT",
      });
    }

    return send(404, "text/plain", "not found");
  });

  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}
