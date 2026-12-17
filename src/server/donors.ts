"use server";

import { and, asc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, donors } from "@/db";
import { writeAuditLog } from "@/lib/audit";
import { requireActionUser, requireAdminUser } from "@/lib/auth";
import {
  assertPermission,
  canManageDonorsAndPledges,
  canSoftDelete,
} from "@/lib/permissions";
import {
  donorFormSchema,
  type DonorFormValues,
} from "@/lib/validations/pledges";
import type { ActionResponse } from "./sites";

export interface DonorOption {
  id: number;
  fullName: string;
  phone: string | null;
  city: string | null;
}

export async function listActiveDonors(): Promise<DonorOption[]> {
  await requireActionUser();

  return db
    .select({
      id: donors.id,
      fullName: donors.fullName,
      phone: donors.phone,
      city: donors.city,
    })
    .from(donors)
    .where(isNull(donors.deletedAt))
    .orderBy(asc(donors.fullName));
}

export async function updateDonorAction(
  donorId: number,
  values: DonorFormValues,
  revalidateTargetPath?: string
): Promise<ActionResponse> {
  try {
    const user = await requireActionUser();
    assertPermission(canManageDonorsAndPledges(user));

    const parsed = donorFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid donor details.",
      };
    }

    const data = parsed.data;
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(donors)
        .where(and(eq(donors.id, donorId), isNull(donors.deletedAt)))
        .limit(1);

      if (!existing) {
        throw new Error("Donor not found.");
      }

      const [updated] = await tx
        .update(donors)
        .set({
          fullName: data.fullName,
          phone: data.phone || null,
          altPhone: data.altPhone || null,
          email: data.email || null,
          address: data.address || null,
          city: data.city || null,
          notes: data.notes || null,
        })
        .where(eq(donors.id, donorId))
        .returning();

      await writeAuditLog(tx, {
        userId: user.id,
        action: "update",
        entityType: "donor",
        entityId: donorId,
        before: existing,
        after: updated,
      });
    });

    if (revalidateTargetPath) {
      revalidatePath(revalidateTargetPath);
    }
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Could not update donor.",
    };
  }
}

export async function softDeleteDonorAction(
  donorId: number
): Promise<ActionResponse> {
  try {
    const user = await requireAdminUser();
    assertPermission(canSoftDelete(user));

    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(donors)
        .where(and(eq(donors.id, donorId), isNull(donors.deletedAt)))
        .limit(1);

      if (!existing) {
        throw new Error("Donor not found.");
      }

      const [deleted] = await tx
        .update(donors)
        .set({ deletedAt: new Date() })
        .where(eq(donors.id, donorId))
        .returning();

      await writeAuditLog(tx, {
        userId: user.id,
        action: "soft_delete",
        entityType: "donor",
        entityId: donorId,
        before: existing,
        after: deleted,
      });
    });

    revalidatePath("/sites");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Could not delete donor.",
    };
  }
}
