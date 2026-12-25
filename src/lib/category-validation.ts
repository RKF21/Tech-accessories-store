import { z } from "zod";

import { slugify } from "@/lib/product-validation";

const baseFields = {
  name: z.string().trim().min(2, "Enter a category name.").max(100),
  description: z
    .string()
    .trim()
    .max(500, "Keep the description under 500 characters.")
    .transform((value) => value || null),
};

const createSchema = z.object(baseFields);
const updateSchema = z.object({
  ...baseFields,
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Enter a URL slug.")
    .max(100)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Use lowercase letters, numbers and single hyphens only.",
    ),
});

export type CategoryCreateInput = z.output<typeof createSchema>;
export type CategoryUpdateInput = z.output<typeof updateSchema>;

type RawForm = Record<string, FormDataEntryValue | null | undefined>;
type ParsedInput<T> =
  { ok: true; data: T } | { ok: false; fieldErrors: Record<string, string> };

function firstErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "name");
    fieldErrors[field] ??= issue.message;
  }
  return fieldErrors;
}

function formStrings(raw: RawForm) {
  return {
    name: typeof raw.name === "string" ? raw.name : "",
    description: typeof raw.description === "string" ? raw.description : "",
    slug: typeof raw.slug === "string" ? raw.slug : "",
  };
}

export function parseCategoryCreateInput(raw: RawForm): ParsedInput<CategoryCreateInput> {
  const result = createSchema.safeParse(formStrings(raw));
  return result.success
    ? { ok: true, data: result.data }
    : { ok: false, fieldErrors: firstErrors(result.error) };
}

export function parseCategoryUpdateInput(raw: RawForm): ParsedInput<CategoryUpdateInput> {
  const result = updateSchema.safeParse(formStrings(raw));
  return result.success
    ? { ok: true, data: result.data }
    : { ok: false, fieldErrors: firstErrors(result.error) };
}

export function categorySlugFromName(name: string): string {
  return slugify(name).replace(/-+$/g, "");
}
