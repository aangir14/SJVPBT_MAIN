"use server";

import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import type { CategoryStatus, PledgeStatus } from "@/config/app";
import {
  db,
  donationCategories,
  donors,
  payments,
  pledges,
  sites,
} from "@/db";
import { writeAuditLog } from "@/lib/audit";
import { requireActionUser, requireAdminUser } from "@/lib/auth";
import { todayIST } from "@/lib/format";
import {
  calculatePaidAndBalance,
  calculateProgressPercent,
  derivePledgeStatus,
  rupeesToPaise,
} from "@/lib/money";
import {
  assertPermission,
  canManageDonorsAndPledges,
  canSoftDelete,
} from "@/lib/permissions";
import {
  createPledgeFormSchema,
  updatePledgeFormSchema,
  type CreatePledgeFormValues,
  type UpdatePledgeFormValues,
} from "@/lib/validations/pledges";
import type { DonorOption } from "./donors";
import type { ActionResponse } from "./sites";

export interface CategoryPledgeRow {
  pledgeId: number;
  categoryId: number;
  siteId: number;
  donorId: number;
  donorName: string;
  phone: string | null;
  altPhone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  donorNotes: string | null;
  pledgedAmountPaise: number;
  pledgeDate: string;
  dueDate: string | null;
  pledgeNotes: string | null;
  statusOverride: PledgeStatus | null;
  paidAmountPaise: number;
  balanceAmountPaise: number;
  excessAmountPaise: number;
  status: PledgeStatus;
  lastPaymentDate: string | null;
}

export interface CategoryPageData {
  site: {
    id: number;
    name: string;
  };
  category: {
    id: number;
    siteId: number;
    name: string;
    description: string | null;
    targetAmountPaise: number;
    status: CategoryStatus;
    displayOrder: number;
    notes: string | null;
  };
  stats: {
    targetAmountPaise: number;
    totalPledgedPaise: number;
    totalReceivedPaise: number;
    totalOutstandingPaise: number;
    progressPercent: number;
    donorCount: number;
  };
  rows: CategoryPledgeRow[];
  donorOptions: Array<DonorOption & { alreadyPledgedInCategory: boolean }>;
}

/**
 * Loads a category's details, summary stats, donor pledge rows, and donor selector options.
 */
export async function getCategoryPageData(
  siteId: number,
  categoryId: number
): Promise<CategoryPageData | null> {
  await requireActionUser();

  if (
    !Number.isInteger(siteId) ||
    siteId <= 0 ||
    !Number.isInteger(categoryId) ||
    categoryId <= 0
  ) {
    return null;
  }

  const [site] = await db
    .select({ id: sites.id, name: sites.name })
    .from(sites)
    .where(and(eq(sites.id, siteId), isNull(sites.deletedAt)))
    .limit(1);

  if (!site) {
    return null;
  }

  const [category] = await db
    .select()
    .from(donationCategories)
    .where(
      and(
        eq(donationCategories.id, categoryId),
        eq(donationCategories.siteId, siteId),
        isNull(donationCategories.deletedAt)
      )
    )
    .limit(1);

  if (!category) {
    return null;
  }

  const pledgeJoinedRows = await db
    .select({
      pledgeId: pledges.id,
      categoryId: pledges.categoryId,
      donorId: donors.id,
      donorName: donors.fullName,
      phone: donors.phone,
      altPhone: donors.altPhone,
      email: donors.email,
      address: donors.address,
      city: donors.city,
      donorNotes: donors.notes,
      pledgedAmountPaise: pledges.pledgedAmountPaise,
      pledgeDate: pledges.pledgeDate,
      dueDate: pledges.dueDate,
      pledgeNotes: pledges.notes,
      statusOverride: pledges.statusOverride,
    })
    .from(pledges)
    .innerJoin(donors, eq(pledges.donorId, donors.id))
    .where(
      and(
        eq(pledges.categoryId, category.id),
        isNull(pledges.deletedAt),
        isNull(donors.deletedAt)
      )
    )
    .orderBy(asc(donors.fullName), asc(pledges.id));

  const pledgeIds = pledgeJoinedRows.map((r) => r.pledgeId);

  const paymentStats =
    pledgeIds.length > 0
      ? await db
          .select({
            pledgeId: payments.pledgeId,
            paidPaise: sql<string>`coalesce(sum(${payments.amountPaise}), 0)`,
            lastPaymentDate: sql<string | null>`max(${payments.paymentDate})`,
          })
          .from(payments)
          .where(
            and(
              inArray(payments.pledgeId, pledgeIds),
              isNull(payments.deletedAt),
              isNull(payments.voidedAt)
            )
          )
          .groupBy(payments.pledgeId)
      : [];

  const paymentAggByPledge = new Map<
    number,
    { paidPaise: number; lastPaymentDate: string | null }
  >();
  for (const row of paymentStats) {
    paymentAggByPledge.set(row.pledgeId, {
      paidPaise: Number(row.paidPaise ?? 0),
      lastPaymentDate: row.lastPaymentDate ?? null,
    });
  }

  const today = todayIST();
  let totalPledgedPaise = 0;
  let totalReceivedPaise = 0;
  let totalOutstandingPaise = 0;

  const pledgedDonorIds = new Set<number>();

  const rows: CategoryPledgeRow[] = pledgeJoinedRows.map((row) => {
    pledgedDonorIds.add(row.donorId);
    const payAgg = paymentAggByPledge.get(row.pledgeId);
    const paidAmountPaise = payAgg?.paidPaise ?? 0;

    const { balancePaise, excessPaise } = calculatePaidAndBalance(
      row.pledgedAmountPaise,
      [paidAmountPaise]
    );

    const status = derivePledgeStatus({
      pledgedAmountPaise: row.pledgedAmountPaise,
      paidAmountPaise,
      dueDate: row.dueDate,
      statusOverride: row.statusOverride,
      today,
    });

    totalPledgedPaise += row.pledgedAmountPaise;
    totalReceivedPaise += paidAmountPaise;
    totalOutstandingPaise += balancePaise;

    return {
      ...row,
      siteId: site.id,
      paidAmountPaise,
      balanceAmountPaise: balancePaise,
      excessAmountPaise: excessPaise,
      status,
      lastPaymentDate: payAgg?.lastPaymentDate ?? null,
    };
  });

  const allDonors = await db
    .select({
      id: donors.id,
      fullName: donors.fullName,
      phone: donors.phone,
      city: donors.city,
    })
    .from(donors)
    .where(isNull(donors.deletedAt))
    .orderBy(asc(donors.fullName));

  return {
    site,
    category: {
      id: category.id,
      siteId: category.siteId,
      name: category.name,
      description: category.description,
      targetAmountPaise: category.targetAmountPaise,
      status: category.status,
      displayOrder: category.displayOrder,
      notes: category.notes,
    },
    stats: {
      targetAmountPaise: category.targetAmountPaise,
      totalPledgedPaise,
      totalReceivedPaise,
      totalOutstandingPaise,
      progressPercent: calculateProgressPercent(
        totalReceivedPaise,
        category.targetAmountPaise
      ),
      donorCount: rows.length,
    },
    rows,
    donorOptions: allDonors.map((d) => ({
      ...d,
      alreadyPledgedInCategory: pledgedDonorIds.has(d.id),
    })),
  };
}

export async function createPledgeAction(
  categoryId: number,
  values: CreatePledgeFormValues
): Promise<ActionResponse<{ pledgeId: number }>> {
  try {
    const user = await requireActionUser();
    assertPermission(canManageDonorsAndPledges(user));

    const parsed = createPledgeFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid pledge details.",
      };
    }

    const data = parsed.data;
    const pledgedAmountPaise = rupeesToPaise(data.pledgedAmountRupees);

    const result = await db.transaction(async (tx) => {
      const [cat] = await tx
        .select({
          id: donationCategories.id,
          siteId: donationCategories.siteId,
        })
        .from(donationCategories)
        .innerJoin(sites, eq(donationCategories.siteId, sites.id))
        .where(
          and(
            eq(donationCategories.id, categoryId),
            isNull(donationCategories.deletedAt),
            isNull(sites.deletedAt)
          )
        )
        .limit(1);

      if (!cat) {
        throw new Error("Category not found.");
      }

      let donorId: number;

      if (data.donorMode === "existing") {
        donorId = Number.parseInt(data.existingDonorId, 10);
        const [existingDonor] = await tx
          .select({ id: donors.id })
          .from(donors)
          .where(and(eq(donors.id, donorId), isNull(donors.deletedAt)))
          .limit(1);

        if (!existingDonor) {
          throw new Error("Selected donor was not found.");
        }

        const [duplicatePledge] = await tx
          .select({ id: pledges.id })
          .from(pledges)
          .where(
            and(
              eq(pledges.categoryId, categoryId),
              eq(pledges.donorId, donorId),
              isNull(pledges.deletedAt)
            )
          )
          .limit(1);

        if (duplicatePledge) {
          throw new Error(
            "This donor already has an active pledge in this category."
          );
        }
      } else {
        const [insertedDonor] = await tx
          .insert(donors)
          .values({
            fullName: data.newDonor.fullName,
            phone: data.newDonor.phone || null,
            altPhone: data.newDonor.altPhone || null,
            email: data.newDonor.email || null,
            address: data.newDonor.address || null,
            city: data.newDonor.city || null,
            notes: data.newDonor.notes || null,
          })
          .returning();

        await writeAuditLog(tx, {
          userId: user.id,
          action: "create",
          entityType: "donor",
          entityId: insertedDonor.id,
          before: null,
          after: insertedDonor,
        });

        donorId = insertedDonor.id;
      }

      const [insertedPledge] = await tx
        .insert(pledges)
        .values({
          categoryId,
          donorId,
          pledgedAmountPaise,
          pledgeDate: data.pledgeDate,
          dueDate: data.dueDate || null,
          notes: data.notes || null,
        })
        .returning();

      await writeAuditLog(tx, {
        userId: user.id,
        action: "create",
        entityType: "pledge",
        entityId: insertedPledge.id,
        before: null,
        after: insertedPledge,
      });

      return { pledgeId: insertedPledge.id, siteId: cat.siteId };
    });

    revalidatePath("/sites");
    revalidatePath(`/sites/${result.siteId}`);
    revalidatePath(`/sites/${result.siteId}/categories/${categoryId}`);

    return { success: true, data: { pledgeId: result.pledgeId } };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Could not create pledge.",
    };
  }
}

export async function updatePledgeAction(
  pledgeId: number,
  values: UpdatePledgeFormValues
): Promise<ActionResponse> {
  try {
    const user = await requireActionUser();
    assertPermission(canManageDonorsAndPledges(user));

    const parsed = updatePledgeFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid pledge details.",
      };
    }

    const data = parsed.data;
    const pledgedAmountPaise = rupeesToPaise(data.pledgedAmountRupees);

    const routeIds = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          pledge: pledges,
          siteId: donationCategories.siteId,
        })
        .from(pledges)
        .innerJoin(
          donationCategories,
          eq(pledges.categoryId, donationCategories.id)
        )
        .where(and(eq(pledges.id, pledgeId), isNull(pledges.deletedAt)))
        .limit(1);

      if (!existing) {
        throw new Error("Pledge not found.");
      }

      const [updated] = await tx
        .update(pledges)
        .set({
          pledgedAmountPaise,
          pledgeDate: data.pledgeDate,
          dueDate: data.dueDate || null,
          notes: data.notes || null,
        })
        .where(eq(pledges.id, pledgeId))
        .returning();

      await writeAuditLog(tx, {
        userId: user.id,
        action: "update",
        entityType: "pledge",
        entityId: pledgeId,
        before: existing.pledge,
        after: updated,
      });

      return {
        siteId: existing.siteId,
        categoryId: existing.pledge.categoryId,
      };
    });

    revalidatePath("/sites");
    revalidatePath(`/sites/${routeIds.siteId}`);
    revalidatePath(
      `/sites/${routeIds.siteId}/categories/${routeIds.categoryId}`
    );

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Could not update pledge.",
    };
  }
}

export async function softDeletePledgeAction(
  pledgeId: number
): Promise<ActionResponse> {
  try {
    const user = await requireAdminUser();
    assertPermission(canSoftDelete(user));

    const routeIds = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          pledge: pledges,
          siteId: donationCategories.siteId,
        })
        .from(pledges)
        .innerJoin(
          donationCategories,
          eq(pledges.categoryId, donationCategories.id)
        )
        .where(and(eq(pledges.id, pledgeId), isNull(pledges.deletedAt)))
        .limit(1);

      if (!existing) {
        throw new Error("Pledge not found.");
      }

      const [deleted] = await tx
        .update(pledges)
        .set({ deletedAt: new Date() })
        .where(eq(pledges.id, pledgeId))
        .returning();

      await writeAuditLog(tx, {
        userId: user.id,
        action: "soft_delete",
        entityType: "pledge",
        entityId: pledgeId,
        before: existing.pledge,
        after: deleted,
      });

      return {
        siteId: existing.siteId,
        categoryId: existing.pledge.categoryId,
      };
    });

    revalidatePath("/sites");
    revalidatePath(`/sites/${routeIds.siteId}`);
    revalidatePath(
      `/sites/${routeIds.siteId}/categories/${routeIds.categoryId}`
    );

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Could not delete pledge.",
    };
  }
}
