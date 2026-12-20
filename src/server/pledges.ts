"use server";
import { activePledge, receivedPayment } from "@/db/active";
import { id, routeScope, checkPledge } from "@/lib/validations/scope";

import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import type { CategoryStatus, PledgeStatus } from "@/config/app";
import {
  transaction,
  donationCategories,
  donors,
  payments,
  pledgeLogs,
  pledges,
  sites,
} from "@/db";
import { writeAuditLog } from "@/lib/audit";
import { requireUser } from "@/lib/auth";

import { todayIST } from "@/lib/format";
import {
  addPaise,
  calculatePaidAndBalance,
  calculateProgressPercent,
  derivePledgeStatus,
  rupeesToPaise,
} from "@/lib/money";

import {
  createPledgeFormSchema,
  revisePledgeFormSchema,
  updatePledgeFormSchema,
  type CreatePledgeFormValues,
  type RevisePledgeFormValues,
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

export interface CategoryDonorOption extends DonorOption {
  alreadyPledgedInCategory: boolean;
  existingPledgedAmountPaise: number | null;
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
  donorOptions: CategoryDonorOption[];
}

async function fetchCategoryPageData(
  siteId: number,
  categoryId: number,
): Promise<CategoryPageData | null> {
  await requireUser("read", true);
  const [siteRows, categoryRows, pledgeJoinedRows, paymentStats, allDonors] =
    await transaction(
      async (tx) =>
        [
          await tx
            .select({ id: sites.id, name: sites.name })
            .from(sites)
            .where(and(eq(sites.id, siteId), isNull(sites.deletedAt)))
            .limit(1),
          await tx
            .select()
            .from(donationCategories)
            .where(
              and(
                eq(donationCategories.id, categoryId),
                eq(donationCategories.siteId, siteId),
                isNull(donationCategories.deletedAt),
              ),
            )
            .limit(1),
          await tx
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
            .where(and(eq(pledges.categoryId, categoryId), activePledge))
            .orderBy(asc(donors.fullName), asc(pledges.id)),
          await tx
            .select({
              pledgeId: payments.pledgeId,
              paidPaise: sql<string>`coalesce(sum(${payments.amountPaise}), 0)`,
              lastPaymentDate: sql<string | null>`max(${payments.paymentDate})`,
            })
            .from(payments)
            .innerJoin(pledges, eq(payments.pledgeId, pledges.id))
            .where(
              and(
                eq(pledges.categoryId, categoryId),
                isNull(pledges.deletedAt),
                receivedPayment,
              ),
            )
            .groupBy(payments.pledgeId),
          await tx
            .select({
              id: donors.id,
              fullName: donors.fullName,
              phone: donors.phone,
              city: donors.city,
            })
            .from(donors)
            .where(isNull(donors.deletedAt))
            .orderBy(asc(donors.fullName)),
        ] as const,
      "snapshot",
    );

  const site = siteRows[0];
  const category = categoryRows[0];
  if (!site || !category) {
    return null;
  }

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

  const existingPledgeByDonor = new Map<number, number>();

  const rows: CategoryPledgeRow[] = pledgeJoinedRows.map((row) => {
    existingPledgeByDonor.set(row.donorId, row.pledgedAmountPaise);
    const payAgg = paymentAggByPledge.get(row.pledgeId);
    const paidAmountPaise = payAgg?.paidPaise ?? 0;

    const { balancePaise, excessPaise } = calculatePaidAndBalance(
      row.pledgedAmountPaise,
      [paidAmountPaise],
    );

    const status = derivePledgeStatus({
      pledgedAmountPaise: row.pledgedAmountPaise,
      paidAmountPaise,
      dueDate: row.dueDate,
      statusOverride: row.statusOverride,
      today,
    });

    totalPledgedPaise = addPaise(totalPledgedPaise, row.pledgedAmountPaise);
    totalReceivedPaise = addPaise(totalReceivedPaise, paidAmountPaise);
    totalOutstandingPaise = addPaise(totalOutstandingPaise, balancePaise);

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
        category.targetAmountPaise,
      ),
      donorCount: rows.length,
    },
    rows,
    donorOptions: allDonors.map((d) => {
      const existingAmount = existingPledgeByDonor.get(d.id) ?? null;
      return {
        ...d,
        alreadyPledgedInCategory: existingAmount !== null,
        existingPledgedAmountPaise: existingAmount,
      };
    }),
  };
}

/**
 * Loads a category's details, summary stats, donor pledge rows, and donor selector options.
 */
export async function getCategoryPageData(
  siteId: number,
  categoryId: number,
): Promise<CategoryPageData | null> {
  await requireUser("read", true);

  if (
    !id.safeParse(siteId).success ||
    siteId <= 0 ||
    !id.safeParse(categoryId).success ||
    categoryId <= 0
  ) {
    return null;
  }

  return fetchCategoryPageData(siteId, categoryId);
}

/**
 * Creates a new pledge (or adds an additional commitment onto an existing donor's
 * pledge in the same category) and writes a `pledge_logs` entry.
 */
export async function createPledgeAction(
  categoryId: number,
  values: CreatePledgeFormValues,
): Promise<ActionResponse<{ pledgeId: number }>> {
  const user = await requireUser("pledges");
  try {
    const parsed = createPledgeFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid pledge details.",
      };
    }

    const data = parsed.data;
    const pledgedAmountPaise = rupeesToPaise(data.pledgedAmountRupees);

    const result = await transaction(async (tx) => {
      const scope = await routeScope();
      if (scope.category !== id.parse(categoryId))
        throw new Error("Wrong category.");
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
            eq(sites.id, scope.site),
            isNull(donationCategories.deletedAt),
            isNull(sites.deletedAt),
          ),
        )
        .limit(1)
        .for("update");

      if (!cat) {
        throw new Error("Category not found.");
      }

      let donorId: number;

      if (data.donorMode === "existing") {
        donorId = id.parse(Number(data.existingDonorId));
        const [existingDonor] = await tx
          .select({ id: donors.id })
          .from(donors)
          .where(and(eq(donors.id, donorId), isNull(donors.deletedAt)))
          .limit(1)
          .for("update");

        if (!existingDonor) {
          throw new Error("Selected donor was not found.");
        }

        // If this donor already has an active pledge in this category, treat this
        // as an additional promise (increase) and log it in pledge_logs.
        const [existingPledge] = await tx
          .select()
          .from(pledges)
          .where(
            and(
              eq(pledges.categoryId, categoryId),
              eq(pledges.donorId, donorId),
              isNull(pledges.deletedAt),
            ),
          )
          .limit(1)
          .for("update");

        if (existingPledge) {
          const newTotalPaise =
            existingPledge.pledgedAmountPaise + pledgedAmountPaise;
          if (!Number.isSafeInteger(newTotalPaise))
            throw new Error("Amount too large.");
          const [updatedPledge] = await tx
            .update(pledges)
            .set({
              pledgedAmountPaise: newTotalPaise,
              dueDate: data.dueDate || existingPledge.dueDate,
              notes: data.notes || existingPledge.notes,
            })
            .where(eq(pledges.id, existingPledge.id))
            .returning();

          const [revision] = await tx
            .insert(pledgeLogs)
            .values({
              pledgeId: existingPledge.id,
              changeType: "increase",
              previousAmountPaise: existingPledge.pledgedAmountPaise,
              newAmountPaise: newTotalPaise,
              deltaPaise: pledgedAmountPaise,
              effectiveDate: data.pledgeDate,
              reason: data.notes || "Additional pledge recorded",
              changedByUserId: user.id,
            })
            .returning();
          await writeAuditLog(tx, {
            userId: user.id,
            action: "create",
            entityType: "pledge_log",
            entityId: revision.id,
            after: revision,
          });

          await writeAuditLog(tx, {
            userId: user.id,
            action: "update",
            entityType: "pledge",
            entityId: existingPledge.id,
            before: existingPledge,
            after: updatedPledge,
          });

          return { pledgeId: existingPledge.id, siteId: cat.siteId };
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

      const [revision] = await tx
        .insert(pledgeLogs)
        .values({
          pledgeId: insertedPledge.id,
          changeType: "initial",
          previousAmountPaise: 0,
          newAmountPaise: pledgedAmountPaise,
          deltaPaise: pledgedAmountPaise,
          effectiveDate: data.pledgeDate,
          reason: data.notes || "Initial pledge commitment",
          changedByUserId: user.id,
        })
        .returning();
      await writeAuditLog(tx, {
        userId: user.id,
        action: "create",
        entityType: "pledge_log",
        entityId: revision.id,
        after: revision,
      });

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
  } catch {
    return {
      success: false,
      error: "Could not create pledge.",
    };
  }
}

/**
 * Increases, decreases, or sets a pledge's promised amount and records a dated `pledge_logs` entry.
 */
export async function revisePledgeAction(
  pledgeId: number,
  values: RevisePledgeFormValues,
): Promise<ActionResponse> {
  const user = await requireUser("pledges");
  try {
    const parsed = revisePledgeFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid revision details.",
      };
    }

    const data = parsed.data;
    const inputAmountPaise = rupeesToPaise(data.amountRupees);

    const routeIds = await transaction(async (tx) => {
      await checkPledge(tx, pledgeId);
      const [existing] = await tx
        .select({
          pledge: pledges,
          siteId: donationCategories.siteId,
        })
        .from(pledges)
        .innerJoin(
          donationCategories,
          eq(pledges.categoryId, donationCategories.id),
        )
        .where(and(eq(pledges.id, pledgeId), isNull(pledges.deletedAt)))
        .limit(1)
        .for("update");

      if (!existing) {
        throw new Error("Pledge not found.");
      }

      const previousAmountPaise = existing.pledge.pledgedAmountPaise;
      let newAmountPaise: number;

      if (data.operation === "increase") {
        newAmountPaise = previousAmountPaise + inputAmountPaise;
      } else if (data.operation === "decrease") {
        newAmountPaise = previousAmountPaise - inputAmountPaise;
      } else {
        newAmountPaise = inputAmountPaise;
      }

      if (!Number.isSafeInteger(newAmountPaise) || newAmountPaise <= 0) {
        throw new Error("Promised amount cannot be reduced to ₹0 or less.");
      }

      const deltaPaise = newAmountPaise - previousAmountPaise;
      if (deltaPaise === 0) {
        throw new Error(
          "New promised amount is the same as the current amount.",
        );
      }

      const changeType = deltaPaise > 0 ? "increase" : "decrease";

      const [updated] = await tx
        .update(pledges)
        .set({ pledgedAmountPaise: newAmountPaise })
        .where(eq(pledges.id, pledgeId))
        .returning();

      const [revision] = await tx
        .insert(pledgeLogs)
        .values({
          pledgeId,
          changeType,
          previousAmountPaise,
          newAmountPaise,
          deltaPaise,
          effectiveDate: data.effectiveDate,
          reason:
            data.reason ||
            (changeType === "increase"
              ? "Donor increased pledge"
              : "Donor decreased pledge"),
          changedByUserId: user.id,
        })
        .returning();
      await writeAuditLog(tx, {
        userId: user.id,
        action: "create",
        entityType: "pledge_log",
        entityId: revision.id,
        after: revision,
      });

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
      `/sites/${routeIds.siteId}/categories/${routeIds.categoryId}`,
    );

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Could not revise pledge.",
    };
  }
}

export async function updatePledgeAction(
  pledgeId: number,
  values: UpdatePledgeFormValues,
): Promise<ActionResponse> {
  const user = await requireUser("pledges");
  try {
    const parsed = updatePledgeFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid pledge details.",
      };
    }

    const data = parsed.data;
    const pledgedAmountPaise = rupeesToPaise(data.pledgedAmountRupees);

    const routeIds = await transaction(async (tx) => {
      await checkPledge(tx, pledgeId);
      const [existing] = await tx
        .select({
          pledge: pledges,
          siteId: donationCategories.siteId,
        })
        .from(pledges)
        .innerJoin(
          donationCategories,
          eq(pledges.categoryId, donationCategories.id),
        )
        .where(and(eq(pledges.id, pledgeId), isNull(pledges.deletedAt)))
        .limit(1)
        .for("update");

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

      const deltaPaise =
        pledgedAmountPaise - existing.pledge.pledgedAmountPaise;
      if (deltaPaise !== 0) {
        const [revision] = await tx
          .insert(pledgeLogs)
          .values({
            pledgeId,
            changeType: deltaPaise > 0 ? "increase" : "decrease",
            previousAmountPaise: existing.pledge.pledgedAmountPaise,
            newAmountPaise: pledgedAmountPaise,
            deltaPaise,
            effectiveDate: todayIST(),
            reason: data.changeReason || "Pledge amount updated",
            changedByUserId: user.id,
          })
          .returning();
        await writeAuditLog(tx, {
          userId: user.id,
          action: "create",
          entityType: "pledge_log",
          entityId: revision.id,
          after: revision,
        });
      }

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
      `/sites/${routeIds.siteId}/categories/${routeIds.categoryId}`,
    );

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Could not update pledge.",
    };
  }
}

export async function softDeletePledgeAction(
  pledgeId: number,
): Promise<ActionResponse> {
  const user = await requireUser("delete");
  try {
    const routeIds = await transaction(async (tx) => {
      await checkPledge(tx, pledgeId);
      const [existing] = await tx
        .select({
          pledge: pledges,
          siteId: donationCategories.siteId,
        })
        .from(pledges)
        .innerJoin(
          donationCategories,
          eq(pledges.categoryId, donationCategories.id),
        )
        .where(and(eq(pledges.id, pledgeId), isNull(pledges.deletedAt)))
        .limit(1)
        .for("update");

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
      `/sites/${routeIds.siteId}/categories/${routeIds.categoryId}`,
    );

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Could not delete pledge.",
    };
  }
}
