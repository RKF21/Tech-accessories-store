import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { FieldError, UserFacingError } from "@/lib/action-result";
import { recordAudit, type AuditActor } from "@/lib/audit";
import type { CategoryCreateInput, CategoryUpdateInput } from "@/lib/category-validation";
import { categorySlugFromName } from "@/lib/category-validation";
import { prisma } from "@/lib/prisma";

async function assertNameAvailable(
  tx: Prisma.TransactionClient,
  name: string,
  excludeId?: string,
) {
  const existing = await tx.category.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    select: { id: true },
  });
  if (existing) throw new FieldError("name", "A category with this name already exists.");
}

async function nextAvailableSlug(tx: Prisma.TransactionClient, base: string) {
  if (!base) {
    throw new FieldError(
      "name",
      "Include at least one English letter or number so a URL slug can be generated.",
    );
  }

  let candidate = base;
  let suffix = 2;
  while (
    await tx.category.findUnique({ where: { slug: candidate }, select: { id: true } })
  ) {
    const ending = `-${suffix}`;
    candidate = `${base.slice(0, 100 - ending.length).replace(/-+$/g, "")}${ending}`;
    suffix += 1;
  }
  return candidate;
}

function mapUniqueRace(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new UserFacingError(
      "A category with this name or URL slug was just saved. Review the details and try again.",
    );
  }
  throw error;
}

export async function createCategory(actor: AuditActor, input: CategoryCreateInput) {
  try {
    return await prisma.$transaction(async (tx) => {
      await assertNameAvailable(tx, input.name);
      const slug = await nextAvailableSlug(tx, categorySlugFromName(input.name));
      const category = await tx.category.create({
        data: { ...input, slug },
        select: { id: true, name: true, slug: true },
      });

      await recordAudit(tx, actor, {
        action: "category.create",
        entityType: "category",
        entityId: category.id,
        details: { name: category.name, slug: category.slug },
      });
      return category;
    });
  } catch (error) {
    return mapUniqueRace(error);
  }
}

/** Category URLs remain stable when an administrator changes the display name. */
export async function updateCategory(
  actor: AuditActor,
  categoryId: string,
  input: CategoryUpdateInput,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.category.findUnique({ where: { id: categoryId } });
      if (!before) throw new UserFacingError("This category no longer exists.");

      await assertNameAvailable(tx, input.name, categoryId);
      const slugOwner = await tx.category.findUnique({
        where: { slug: input.slug },
        select: { id: true },
      });
      if (slugOwner && slugOwner.id !== categoryId) {
        throw new FieldError("slug", "Another category already uses this URL slug.");
      }

      const changes: Record<string, { from: unknown; to: unknown }> = {};
      if (before.name !== input.name) {
        changes.name = { from: before.name, to: input.name };
      }
      if (before.slug !== input.slug) {
        changes.slug = { from: before.slug, to: input.slug };
      }
      if (before.description !== input.description) {
        changes.description = { from: before.description, to: input.description };
      }

      if (Object.keys(changes).length === 0) {
        return { id: before.id, slug: before.slug, changed: false };
      }

      await tx.category.update({ where: { id: categoryId }, data: input });
      await recordAudit(tx, actor, {
        action: "category.update",
        entityType: "category",
        entityId: categoryId,
        details: { changes } as Prisma.InputJsonObject,
      });
      return { id: before.id, slug: input.slug, changed: true };
    });
  } catch (error) {
    return mapUniqueRace(error);
  }
}

export async function setCategoryActive(
  actor: AuditActor,
  categoryId: string,
  isActive: boolean,
) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.category.findUnique({
      where: { id: categoryId },
      select: { id: true, name: true, slug: true, isActive: true },
    });
    if (!before) throw new UserFacingError("This category no longer exists.");
    if (before.isActive === isActive) return { slug: before.slug, changed: false };

    await tx.category.update({ where: { id: categoryId }, data: { isActive } });
    await recordAudit(tx, actor, {
      action: isActive ? "category.restore" : "category.archive",
      entityType: "category",
      entityId: categoryId,
      details: { name: before.name, slug: before.slug },
    });
    return { slug: before.slug, changed: true };
  });
}

export async function deleteCategory(actor: AuditActor, categoryId: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const category = await tx.category.findUnique({
        where: { id: categoryId },
        select: {
          id: true,
          name: true,
          slug: true,
          _count: { select: { products: true } },
        },
      });
      if (!category) throw new UserFacingError("This category no longer exists.");
      if (category._count.products > 0) {
        throw new UserFacingError(
          `This category still has ${category._count.products} product(s). ` +
            "Reassign or remove those products before deleting it.",
        );
      }

      await tx.category.delete({ where: { id: categoryId } });
      await recordAudit(tx, actor, {
        action: "category.delete",
        entityType: "category",
        entityId: categoryId,
        details: { name: category.name, slug: category.slug, products: 0 },
      });
      return { slug: category.slug };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      throw new UserFacingError(
        "This category has products assigned to it. Reassign them before deleting the category.",
      );
    }
    throw error;
  }
}
