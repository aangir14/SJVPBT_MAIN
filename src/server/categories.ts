"use server";
import { id, routeScope } from "@/lib/validations/scope";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { transaction, donationCategories, sites } from "@/db";
import { writeAuditLog } from "@/lib/audit";
import { requireUser } from "@/lib/auth";

import { rupeesToPaise } from "@/lib/money";

import {
  categoryFormSchema,
  type CategoryFormValues,
} from "@/lib/validations/sites";
import type { ActionResponse } from "./sites";

export async function createCategoryAction(
  siteId: number,
  values: CategoryFormValues,
): Promise<ActionResponse<{ id: number }>> {
  const user = await requireUser("categories");
  try {
    const scope = await routeScope();

    const parsed = categoryFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid category details.",
      };
    }

    const data = parsed.data;
    const targetAmountPaise = rupeesToPaise(data.targetAmountRupees);
    const displayOrder = data.displayOrder
      ? Number.parseInt(data.displayOrder, 10)
      : 0;

    const created = await transaction(async (tx) => {
      if (scope.site !== id.parse(siteId)) throw new Error("Wrong site.");
      const [parentSite] = await tx
        .select({ id: sites.id })
        .from(sites)
        .where(and(eq(sites.id, siteId), isNull(sites.deletedAt)))
        .limit(1)
        .for("update");

      if (!parentSite) {
        throw new Error("Parent site not found.");
      }

      const [inserted] = await tx
        .insert(donationCategories)
        .values({
          siteId,
          name: data.name,
          description: data.description || null,
          targetAmountPaise,
          status: data.status,
          displayOrder,
          notes: data.notes || null,
        })
        .returning();

      await writeAuditLog(tx, {
        userId: user.id,
        action: "create",
        entityType: "category",
        entityId: inserted.id,
        before: null,
        after: inserted,
      });

      return inserted;
    });

    revalidatePath("/sites");
    revalidatePath(`/sites/${siteId}`);
    return { success: true, data: { id: created.id } };
  } catch {
    return {
      success: false,
      error: "Could not create category.",
    };
  }
}

export async function updateCategoryAction(
  categoryId: number,
  values: CategoryFormValues,
): Promise<ActionResponse> {
  const user = await requireUser("categories");
  try {
    const scope = await routeScope();

    const parsed = categoryFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid category details.",
      };
    }

    const data = parsed.data;
    const targetAmountPaise = rupeesToPaise(data.targetAmountRupees);
    const displayOrder = data.displayOrder
      ? Number.parseInt(data.displayOrder, 10)
      : 0;

    const siteId = await transaction(async (tx) => {
      if (scope.category && scope.category !== categoryId)
        throw new Error("Wrong category.");
      const [existing] = await tx
        .select({ category: donationCategories })
        .from(donationCategories)
        .innerJoin(sites, eq(sites.id, donationCategories.siteId))
        .where(
          and(
            eq(donationCategories.id, id.parse(categoryId)),
            eq(donationCategories.siteId, scope.site),
            isNull(sites.deletedAt),
            isNull(donationCategories.deletedAt),
          ),
        )
        .limit(1)
        .for("update");

      if (!existing) {
        throw new Error("Category not found.");
      }

      const [updated] = await tx
        .update(donationCategories)
        .set({
          name: data.name,
          description: data.description || null,
          targetAmountPaise,
          status: data.status,
          displayOrder,
          notes: data.notes || null,
        })
        .where(eq(donationCategories.id, categoryId))
        .returning();

      await writeAuditLog(tx, {
        userId: user.id,
        action: "update",
        entityType: "category",
        entityId: categoryId,
        before: existing.category,
        after: updated,
      });

      return existing.category.siteId;
    });

    revalidatePath("/sites");
    revalidatePath(`/sites/${siteId}`);
    revalidatePath(`/sites/${siteId}/categories/${categoryId}`);
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Could not update category.",
    };
  }
}

export async function softDeleteCategoryAction(
  categoryId: number,
): Promise<ActionResponse<{ siteId: number }>> {
  const user = await requireUser("delete");
  try {
    const scope = await routeScope();

    const siteId = await transaction(async (tx) => {
      if (scope.category && scope.category !== categoryId)
        throw new Error("Wrong category.");
      const [existing] = await tx
        .select({ category: donationCategories })
        .from(donationCategories)
        .innerJoin(sites, eq(sites.id, donationCategories.siteId))
        .where(
          and(
            eq(donationCategories.id, id.parse(categoryId)),
            eq(donationCategories.siteId, scope.site),
            isNull(sites.deletedAt),
            isNull(donationCategories.deletedAt),
          ),
        )
        .limit(1)
        .for("update");

      if (!existing) {
        throw new Error("Category not found.");
      }

      const [deleted] = await tx
        .update(donationCategories)
        .set({ deletedAt: new Date() })
        .where(eq(donationCategories.id, categoryId))
        .returning();

      await writeAuditLog(tx, {
        userId: user.id,
        action: "soft_delete",
        entityType: "category",
        entityId: categoryId,
        before: existing.category,
        after: deleted,
      });

      return existing.category.siteId;
    });

    revalidatePath("/sites");
    revalidatePath(`/sites/${siteId}`);
    return { success: true, data: { siteId } };
  } catch {
    return {
      success: false,
      error: "Could not delete category.",
    };
  }
}
