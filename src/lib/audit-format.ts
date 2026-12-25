type Details = Record<string, unknown> | null;

const asRecord = (value: unknown): Details =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const show = (value: unknown) =>
  value === null || value === undefined || value === "" ? "—" : String(value);

/** One readable line describing an audit entry. */
export function describeAudit(action: string, rawDetails: unknown): string {
  const details = asRecord(rawDetails);

  switch (action) {
    case "product.create":
      return "Created the product";

    case "product.update": {
      const changes = asRecord(details?.changes) ?? {};
      const parts = Object.entries(changes).map(([field, change]) => {
        const { from, to } = asRecord(change) ?? {};
        // Long text is summarised; the full text is not worth reading in a log.
        return field === "description"
          ? "description edited"
          : `${field}: ${show(from)} → ${show(to)}`;
      });
      return parts.length > 0 ? `Changed ${parts.join("; ")}` : "Saved the product";
    }

    case "product.stock_adjust": {
      const delta = Number(details?.delta ?? 0);
      const sign = delta > 0 ? "+" : "";
      return `Stock ${sign}${delta} (${show(details?.from)} → ${show(details?.to)}) · ${show(details?.reason)}`;
    }

    case "order.fulfillment": {
      const note = details?.note ? ` · ${String(details.note)}` : "";
      const refund = details?.refundRequired ? " · REFUND NEEDED (paid online)" : "";
      return `Status ${show(details?.from)} → ${show(details?.to)}${note}${refund}`;
    }

    case "payment.duplicate":
      return "A second payment arrived for an order that was already paid · REFUND NEEDED (check the SSLCOMMERZ panel)";
    case "payment.after_cancellation":
      return "A payment arrived after the order was cancelled or expired · REFUND NEEDED (check the SSLCOMMERZ panel)";
    case "payment.mismatch":
      return "The gateway reported a different amount or currency than the order · CHECK in the SSLCOMMERZ panel";
    case "courier.book":
      return `Booked courier ${show(details?.provider)} · tracking ${show(details?.trackingCode)}`;
    case "courier.cancel":
      return `Cancelled the courier booking · ${show(details?.trackingCode)}`;
    case "category.create":
      return `Created the category ${show(details?.name)}`;

    case "category.update": {
      const changes = asRecord(details?.changes) ?? {};
      const parts = Object.entries(changes).map(([field, change]) => {
        const { from, to } = asRecord(change) ?? {};
        return field === "description"
          ? "description edited"
          : `${field}: ${show(from)} → ${show(to)}`;
      });
      return parts.length > 0 ? `Changed ${parts.join("; ")}` : "Saved the category";
    }

    case "category.archive":
      return `Archived the category ${show(details?.name)}`;

    case "category.restore":
      return `Restored the category ${show(details?.name)}`;

    case "category.delete":
      return `Permanently deleted the category ${show(details?.name)}`;

    case "product.delete":
      return `Permanently deleted ${show(details?.name)} (${show(details?.sku)}) · ${show(details?.orders)} order(s), ${show(details?.carts)} cart(s), ${show(details?.images)} image(s) affected`;
    case "product.image_add":
      return "Added a product image";
    case "product.image_delete":
      return "Deleted a product image";
    case "product.image_primary":
      return "Made an image the primary image";

    case "user.promote_admin":
      return "Granted administrator access";

    default:
      return action;
  }
}
