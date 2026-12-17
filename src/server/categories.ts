"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, donationCategories, sites } from "@/db";
import { writeAuditLog } from "@/lib/audit";
import { requireAdminUser } from "@/lib/auth";
import { invalidateCategoryCaches } from "@/lib/cache";
import { rupeesToPaise } from "@/lib/money";
import {
  assertPermission,
  canCreateCategory,
  canDeleteCategory,
  canEditCategory,
} from "@/lib/permissions";
import {
  categoryFormSchema,
  type CategoryFormValues,
} from "@/lib/validations/sites";
import type { ActionResponse } from "./sites";

export async function createCategoryAction(
  siteId: number,
  values: CategoryFormValues
): Promise<ActionResponse<{ id: number }>> {
  try {
    const user = await requireAdminUser();
    assertPermission(canCreateCategory(user));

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

    const created = await db.transaction(async (tx) => {
      const [parentSite] = await tx
        .select({ id: sites.id })
        .from(sites)
        .where(and(eq(sites.id, siteId), isNull(sites.deletedAt)))
        .limit(1);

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

    invalidateCategoryCaches({ siteId, categoryId: created.id });
    revalidatePath("/sites");
    revalidatePath(`/sites/${siteId}`);
    return { success: true, data: { id: created.id } };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Could not create category.",
    };
  }
}

export async function updateCategoryAction(
  categoryId: number,
  values: CategoryFormValues
): Promise<ActionResponse> {
  try {
    const user = await requireAdminUser();
    assertPermission(canEditCategory(user));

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

    const siteId = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(donationCategories)
        .where(
          and(
            eq(donationCategories.id, categoryId),
            isNull(donationCategories.deletedAt)
          )
        )
        .limit(1);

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
        before: existing,
        after: updated,
      });

      return existing.siteId;
    });

    invalidateCategoryCaches({ siteId, categoryId });
    revalidatePath("/sites");
    revalidatePath(`/sites/${siteId}`);
    revalidatePath(`/sites/${siteId}/categories/${categoryId}`);
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Could not update category.",
    };
  }
}

export async function softDeleteCategoryAction(
  categoryId: number
): Promise<ActionResponse<{ siteId: number }>> {
  try {
    const user = await requireAdminUser();
    assertPermission(canDeleteCategory(user));

    const siteId = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(donationCategories)
        .where(
          and(
            eq(donationCategories.id, categoryId),
            isNull(donationCategories.deletedAt)
          )
        )
        .limit(1);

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
        before: existing,
        after: deleted,
      });

      return existing.siteId;
    });

    invalidateCategoryCaches({ siteId, categoryId });
    revalidatePath("/sites");
    revalidatePath(`/sites/${siteId}`);
    return { success: true, data: { siteId } };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Could not delete category.",
    };
  }
}
