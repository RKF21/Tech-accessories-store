import type { EmailKind } from "@/generated/prisma/enums";
import { formatMoney } from "@/lib/demo-products";

export type OrderEmailData = {
  orderId: string;
  orderNumber: string;
  recipientName: string;
  paymentMethod: "COD" | "SIMULATED_ONLINE";
  items: { name: string; quantity: number; lineTotalTk: number }[];
  subtotalTk: number;
  deliveryFeeTk: number;
  totalTk: number;
  deliveryName: string;
  address: string[];
  /** Present once a courier has been booked. */
  tracking?: { courier: string; code: string };
  /** Absolute site origin, e.g. https://shop.example. */
  siteUrl: string;
};

export type RenderedEmail = { subject: string; text: string; html: string };

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** Subject lines must be a single line, whatever a customer typed in their name. */
const oneLine = (value: string) => value.replace(/[\r\n]+/g, " ").trim();

type Copy = { subject: string; heading: string; intro: (data: OrderEmailData) => string };

const COPY: Record<EmailKind, Copy> = {
  ORDER_CONFIRMED: {
    subject: "We've received your order",
    heading: "Thank you for your order",
    intro: (d) =>
      d.paymentMethod === "COD"
        ? "Your order is confirmed. You'll pay in cash when it arrives."
        : "Your payment was received and your order is confirmed.",
  },
  ORDER_SHIPPED: {
    subject: "Your order is on its way",
    heading: "Your order has shipped",
    intro: () => "Your order has left our hands and is on its way to you.",
  },
  ORDER_DELIVERED: {
    subject: "Your order was delivered",
    heading: "Delivered",
    intro: (d) =>
      d.paymentMethod === "COD"
        ? "Your order has been delivered. Thank you for your payment."
        : "Your order has been delivered. We hope you enjoy it.",
  },
  ORDER_CANCELLED: {
    subject: "Your order was cancelled",
    heading: "Your order was cancelled",
    intro: () =>
      "This order has been cancelled. If you have questions, please contact the store.",
  },
};

export function renderOrderEmail(kind: EmailKind, data: OrderEmailData): RenderedEmail {
  const copy = COPY[kind];
  const subject = oneLine(`${copy.subject} · ${data.orderNumber}`);
  const intro = copy.intro(data);
  const orderUrl = new URL(`/account/orders/${data.orderId}`, data.siteUrl).toString();
  const greeting = `Hi ${oneLine(data.recipientName)},`;

  const textLines = [
    greeting,
    "",
    intro,
    "",
    `Order ${data.orderNumber}`,
    ...data.items.map(
      (item) => `  ${item.quantity} × ${item.name} — ${formatMoney(item.lineTotalTk)}`,
    ),
    "",
    `Subtotal: ${formatMoney(data.subtotalTk)}`,
    `Delivery (${data.deliveryName}): ${formatMoney(data.deliveryFeeTk)}`,
    `Total: ${formatMoney(data.totalTk)}`,
    "",
    "Delivering to:",
    ...data.address.map((line) => `  ${line}`),
    "",
    ...(data.tracking
      ? [`Courier: ${data.tracking.courier} · Tracking code: ${data.tracking.code}`, ""]
      : []),
    `View your order: ${orderUrl}`,
    "",
    "— NEXORA",
  ];

  const row = (left: string, right: string, bold = false) =>
    `<tr><td style="padding:6px 0;${bold ? "font-weight:700;" : ""}">${left}</td>` +
    `<td style="padding:6px 0;text-align:right;${bold ? "font-weight:700;" : ""}">${right}</td></tr>`;

  const html = `<!doctype html>
<html lang="en"><body style="margin:0;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#111827;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;padding:32px;">
<tr><td>
<p style="margin:0 0 4px;font-size:12px;letter-spacing:3px;color:#2a5be0;font-weight:700;">NEXORA</p>
<h1 style="margin:0 0 16px;font-size:24px;">${escapeHtml(copy.heading)}</h1>
<p style="margin:0 0 20px;line-height:1.6;">${escapeHtml(greeting)}<br>${escapeHtml(intro)}</p>
<p style="margin:0 0 8px;font-size:13px;color:#667085;">Order ${escapeHtml(data.orderNumber)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e3e8f0;font-size:14px;">
${data.items.map((item) => row(`${item.quantity} × ${escapeHtml(item.name)}`, escapeHtml(formatMoney(item.lineTotalTk)))).join("\n")}
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e3e8f0;font-size:14px;margin-top:8px;">
${row("Subtotal", escapeHtml(formatMoney(data.subtotalTk)))}
${row(`Delivery (${escapeHtml(data.deliveryName)})`, escapeHtml(formatMoney(data.deliveryFeeTk)))}
${row("Total", escapeHtml(formatMoney(data.totalTk)), true)}
</table>
<p style="margin:20px 0 4px;font-size:13px;color:#667085;">Delivering to</p>
<p style="margin:0 0 24px;line-height:1.5;font-size:14px;">${data.address.map(escapeHtml).join("<br>")}</p>
${data.tracking ? `<p style="margin:0 0 20px;font-size:14px;">Courier: ${escapeHtml(data.tracking.courier)}<br>Tracking code: <strong>${escapeHtml(data.tracking.code)}</strong></p>` : ""}
<a href="${escapeHtml(orderUrl)}" style="display:inline-block;background:#2a5be0;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:700;font-size:14px;">View your order</a>
</td></tr></table></td></tr></table></body></html>`;

  return { subject, text: textLines.join("\n"), html };
}
