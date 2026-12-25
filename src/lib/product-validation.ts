import { z } from "zod";

export const MAX_PRICE_TK = 10_000_000;
export const MAX_STOCK = 1_000_000;
export const MAX_STOCK_ADJUSTMENT = 100_000;
export const PRODUCT_STATUSES = ["DRAFT", "ACTIVE", "ARCHIVED"] as const;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** ASCII URL slug from a product name; "" when nothing usable remains. */
export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

const wholeNumber = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, `${label} must be a whole number.`)
    .transform(Number)
    .pipe(
      z
        .number()
        .min(min, `${label} must be at least ${min}.`)
        .max(max, `${label} must be at most ${max.toLocaleString("en-US")}.`),
    );

const optionalWholeNumber = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .pipe(wholeNumber(label, min, max).nullable().or(z.null()));

const baseFields = {
  name: z.string().trim().min(2, "Enter the product name.").max(120),
  slug: z.string().trim().toLowerCase().max(100),
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9-]{2,39}$/, "Use 3–40 letters, numbers or hyphens."),
  summary: z
    .string()
    .trim()
    .max(200, "Keep the summary under 200 characters.")
    .transform((value) => value || null),
  description: z
    .string()
    .trim()
    .min(10, "Write at least a short description.")
    .max(5000, "Keep the description under 5,000 characters."),
  priceTk: wholeNumber("Price", 1, MAX_PRICE_TK),
  compareAtPriceTk: optionalWholeNumber("Compare-at price", 1, MAX_PRICE_TK),
  status: z.enum(PRODUCT_STATUSES),
  isFeatured: z.boolean(),
  categoryId: z.string().trim().min(1, "Choose a category.").max(100),
};

type RuleInput = {
  name: string;
  slug: string;
  priceTk: number;
  compareAtPriceTk: number | null;
};

function applyProductRules(value: RuleInput, ctx: z.RefinementCtx) {
  const slug = value.slug || slugify(value.name);
  if (!slug) {
    ctx.addIssue({
      code: "custom",
      path: ["slug"],
      message: "Enter a URL slug (letters, numbers and hyphens).",
    });
  } else if (!SLUG_PATTERN.test(slug)) {
    ctx.addIssue({
      code: "custom",
      path: ["slug"],
      message: "Use lowercase letters, numbers and single hyphens only.",
    });
  }
  if (value.compareAtPriceTk !== null && value.compareAtPriceTk <= value.priceTk) {
    ctx.addIssue({
      code: "custom",
      path: ["compareAtPriceTk"],
      message: "Compare-at price must be higher than the price, or left empty.",
    });
  }
}

const updateSchema = z.object(baseFields).superRefine(applyProductRules);
const createSchema = z
  .object({ ...baseFields, stockQuantity: wholeNumber("Stock", 0, MAX_STOCK) })
  .superRefine(applyProductRules);

export type ProductUpdateInput = z.output<typeof updateSchema>;
export type ProductCreateInput = z.output<typeof createSchema>;

export type ParsedForm<T> =
  { ok: true; data: T } | { ok: false; fieldErrors: Record<string, string> };

type RawForm = Record<string, FormDataEntryValue | null | undefined>;

function toStrings(raw: RawForm): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const [key, value] of Object.entries(raw)) {
    out[key] = typeof value === "string" ? value : "";
  }
  // An HTML checkbox is present only when ticked.
  out.isFeatured = raw.isFeatured === "on" || raw.isFeatured === "true";
  return out;
}

function firstErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    fieldErrors[key] ??= issue.message;
  }
  return fieldErrors;
}

function finish<T extends { slug: string; name: string }>(data: T): T {
  return { ...data, slug: data.slug || slugify(data.name) };
}

export function parseProductUpdate(raw: RawForm): ParsedForm<ProductUpdateInput> {
  const result = updateSchema.safeParse(toStrings(raw));
  return result.success
    ? { ok: true, data: finish(result.data) }
    : { ok: false, fieldErrors: firstErrors(result.error) };
}

export function parseProductCreate(raw: RawForm): ParsedForm<ProductCreateInput> {
  const result = createSchema.safeParse(toStrings(raw));
  return result.success
    ? { ok: true, data: finish(result.data) }
    : { ok: false, fieldErrors: firstErrors(result.error) };
}

export const stockAdjustmentSchema = z.object({
  productId: z.string().trim().min(1).max(100),
  delta: z
    .string()
    .trim()
    .regex(/^[+-]?\d+$/, "Enter a whole number such as 10 or -2.")
    .transform(Number)
    .pipe(
      z
        .number()
        .refine((n) => n !== 0, "The change cannot be zero.")
        .refine(
          (n) => Math.abs(n) <= MAX_STOCK_ADJUSTMENT,
          `Change by at most ${MAX_STOCK_ADJUSTMENT.toLocaleString("en-US")} at a time.`,
        ),
    ),
  reason: z.string().trim().min(3, "Give a short reason (for the audit log).").max(200),
});

export type StockAdjustmentInput = z.output<typeof stockAdjustmentSchema>;
