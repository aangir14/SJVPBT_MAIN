"use server";

import { and, desc, eq, isNull } from "drizzle-orm";
import { revalidatePath, unstable_cache } from "next/cache";
import type { PaymentMode, PledgeChangeType } from "@/config/app";
import {
  db,
  dbRead,
  donationCategories,
  donors,
  payments,
  pledgeLogs,
  pledges,
  sites,
  users,
} from "@/db";
import { writeAuditLog } from "@/lib/audit";
import { requireActionUser, requireAdminUser } from "@/lib/auth";
import {
  CACHE_TAGS,
  DATA_CACHE_TTL_SECONDS,
  invalidateCategoryCaches,
} from "@/lib/cache";
import { rupeesToPaise } from "@/lib/money";
import {
  assertPermission,
  canRecordPayment,
  canVoidPayment,
} from "@/lib/permissions";
import {
  paymentFormSchema,
  voidPaymentFormSchema,
  type PaymentFormValues,
  type VoidPaymentFormValues,
} from "@/lib/validations/pledges";
import type { ActionResponse } from "./sites";

export interface InstallmentRow {
  id: number;
  pledgeId: number;
  amountPaise: number;
  paymentDate: string;
  paymentMode: PaymentMode;
  receiptNumber: string | null;
  referenceNo: string | null;
  receivedByUserId: number;
  receivedByName: string;
  notes: string | null;
  voidedAt: string | null;
  voidReason: string | null;
}

export interface PledgeLogRow {
  id: number;
  pledgeId: number;
  changeType: PledgeChangeType;
  previousAmountPaise: number;
  newAmountPaise: number;
  deltaPaise: number;
  effectiveDate: string;
  reason: string | null;
  changedByName: string;
  createdAt: string;
}

export interface PledgeDrawerDetails {
  installments: InstallmentRow[];
  pledgeLogs: PledgeLogRow[];
}

async function fetchCachedPledgeDrawerDetails(
  pledgeId: number
): Promise<PledgeDrawerDetails> {
  return unstable_cache(
    async (): Promise<PledgeDrawerDetails> => {
      const [paymentRows, logRows] = await dbRead.batch([
        dbRead
          .select({
            id: payments.id,
            pledgeId: payments.pledgeId,
            amountPaise: payments.amountPaise,
            paymentDate: payments.paymentDate,
            paymentMode: payments.paymentMode,
            receiptNumber: payments.receiptNumber,
            referenceNo: payments.referenceNo,
            receivedByUserId: payments.receivedByUserId,
            receivedByName: users.displayName,
            notes: payments.notes,
            voidedAt: payments.voidedAt,
            voidReason: payments.voidReason,
          })
          .from(payments)
          .innerJoin(users, eq(payments.receivedByUserId, users.id))
          .where(
            and(eq(payments.pledgeId, pledgeId), isNull(payments.deletedAt))
          )
          .orderBy(desc(payments.paymentDate), desc(payments.id)),
        dbRead
          .select({
            id: pledgeLogs.id,
            pledgeId: pledgeLogs.pledgeId,
            changeType: pledgeLogs.changeType,
            previousAmountPaise: pledgeLogs.previousAmountPaise,
            newAmountPaise: pledgeLogs.newAmountPaise,
            deltaPaise: pledgeLogs.deltaPaise,
            effectiveDate: pledgeLogs.effectiveDate,
            reason: pledgeLogs.reason,
            changedByName: users.displayName,
            createdAt: pledgeLogs.createdAt,
          })
          .from(pledgeLogs)
          .innerJoin(users, eq(pledgeLogs.changedByUserId, users.id))
          .where(eq(pledgeLogs.pledgeId, pledgeId))
          .orderBy(desc(pledgeLogs.effectiveDate), desc(pledgeLogs.id)),
      ]);

      return {
        installments: paymentRows.map((r) => ({
          ...r,
          voidedAt: r.voidedAt ? r.voidedAt.toISOString() : null,
        })),
        pledgeLogs: logRows.map((l) => ({
          ...l,
          createdAt: l.createdAt.toISOString(),
        })),
      };
    },
    ["pledge-drawer-details", String(pledgeId)],
    {
      revalidate: DATA_CACHE_TTL_SECONDS,
      tags: [CACHE_TAGS.pledge(pledgeId)],
    }
  )();
}

/**
 * Fetches both installments and pledge revision logs for the View drawer in one cached batch.
 */
export async function getPledgeDrawerDetailsAction(
  pledgeId: number
): Promise<ActionResponse<PledgeDrawerDetails>> {
  try {
    await requireActionUser();

    if (!Number.isInteger(pledgeId) || pledgeId <= 0) {
      return { success: false, error: "Invalid pledge." };
    }

    const details = await fetchCachedPledgeDrawerDetails(pledgeId);
    return { success: true, data: details };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Could not load pledge details.",
    };
  }
}

export async function checkReceiptNumberExistsAction(
  receiptNumber: string
): Promise<{ exists: boolean }> {
  await requireActionUser();

  const trimmed = receiptNumber.trim();
  if (!trimmed) {
    return { exists: false };
  }

  const [match] = await dbRead
    .select({ id: payments.id })
    .from(payments)
    .where(
      and(
        eq(payments.receiptNumber, trimmed),
        isNull(payments.deletedAt),
        isNull(payments.voidedAt)
      )
    )
    .limit(1);

  return { exists: Boolean(match) };
}

export async function createPaymentAction(
  pledgeId: number,
  values: PaymentFormValues
): Promise<ActionResponse<{ id: number }>> {
  try {
    const user = await requireActionUser();
    assertPermission(canRecordPayment(user));

    const parsed = paymentFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid payment details.",
      };
    }

    const data = parsed.data;
    const amountPaise = rupeesToPaise(data.amountRupees);
    if (amountPaise <= 0) {
      return {
        success: false,
        error: "Installment amount must be greater than ₹0.",
      };
    }

    const result = await db.transaction(async (tx) => {
      const [pledgeRow] = await tx
        .select({
          pledgeId: pledges.id,
          categoryId: pledges.categoryId,
          siteId: donationCategories.siteId,
        })
        .from(pledges)
        .innerJoin(
          donationCategories,
          eq(pledges.categoryId, donationCategories.id)
        )
        .innerJoin(sites, eq(donationCategories.siteId, sites.id))
        .where(
          and(
            eq(pledges.id, pledgeId),
            isNull(pledges.deletedAt),
            isNull(donationCategories.deletedAt),
            isNull(sites.deletedAt)
          )
        )
        .limit(1);

      if (!pledgeRow) {
        throw new Error("Pledge not found.");
      }

      const [inserted] = await tx
        .insert(payments)
        .values({
          pledgeId,
          amountPaise,
          paymentDate: data.paymentDate,
          paymentMode: data.paymentMode,
          receiptNumber: data.receiptNumber || null,
          referenceNo: data.referenceNo || null,
          receivedByUserId: user.id,
          notes: data.notes || null,
        })
        .returning();

      await writeAuditLog(tx, {
        userId: user.id,
        action: "create",
        entityType: "payment",
        entityId: inserted.id,
        before: null,
        after: inserted,
      });

      return {
        paymentId: inserted.id,
        siteId: pledgeRow.siteId,
        categoryId: pledgeRow.categoryId,
      };
    });

    invalidateCategoryCaches({
      siteId: result.siteId,
      categoryId: result.categoryId,
      pledgeId,
    });
    revalidatePath("/sites");
    revalidatePath(`/sites/${result.siteId}`);
    revalidatePath(
      `/sites/${result.siteId}/categories/${result.categoryId}`
    );

    return { success: true, data: { id: result.paymentId } };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Could not record installment.",
    };
  }
}

export async function voidPaymentAction(
  paymentId: number,
  values: VoidPaymentFormValues
): Promise<ActionResponse> {
  try {
    const user = await requireAdminUser();
    assertPermission(canVoidPayment(user));

    const parsed = voidPaymentFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Void reason is required.",
      };
    }

    const reason = parsed.data.voidReason;

    const routeIds = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          payment: payments,
          categoryId: pledges.categoryId,
          siteId: donationCategories.siteId,
        })
        .from(payments)
        .innerJoin(pledges, eq(payments.pledgeId, pledges.id))
        .innerJoin(
          donationCategories,
          eq(pledges.categoryId, donationCategories.id)
        )
        .where(and(eq(payments.id, paymentId), isNull(payments.deletedAt)))
        .limit(1);

      if (!existing) {
        throw new Error("Payment not found.");
      }

      if (existing.payment.voidedAt) {
        throw new Error("This payment is already voided.");
      }

      const [updated] = await tx
        .update(payments)
        .set({
          voidedAt: new Date(),
          voidReason: reason,
        })
        .where(eq(payments.id, paymentId))
        .returning();

      await writeAuditLog(tx, {
        userId: user.id,
        action: "void",
        entityType: "payment",
        entityId: paymentId,
        before: existing.payment,
        after: updated,
      });

      return {
        siteId: existing.siteId,
        categoryId: existing.categoryId,
        pledgeId: existing.payment.pledgeId,
      };
    });

    invalidateCategoryCaches({
      siteId: routeIds.siteId,
      categoryId: routeIds.categoryId,
      pledgeId: routeIds.pledgeId,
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
      error: err instanceof Error ? err.message : "Could not void payment.",
    };
  }
}

export interface PrintableReceiptData {
  paymentId: number;
  receiptNumber: string | null;
  paymentDate: string;
  paymentMode: PaymentMode;
  amountPaise: number;
  referenceNo: string | null;
  notes: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  receivedByName: string;
  donorName: string;
  donorPhone: string | null;
  donorAddress: string | null;
  donorCity: string | null;
  siteId: number;
  siteName: string;
  categoryId: number;
  categoryName: string;
  pledgedAmountPaise: number;
}

export async function getPrintableReceipt(
  paymentId: number
): Promise<PrintableReceiptData | null> {
  await requireActionUser();

  if (!Number.isInteger(paymentId) || paymentId <= 0) {
    return null;
  }

  const [row] = await dbRead
    .select({
      paymentId: payments.id,
      receiptNumber: payments.receiptNumber,
      paymentDate: payments.paymentDate,
      paymentMode: payments.paymentMode,
      amountPaise: payments.amountPaise,
      referenceNo: payments.referenceNo,
      notes: payments.notes,
      voidedAt: payments.voidedAt,
      voidReason: payments.voidReason,
      receivedByName: users.displayName,
      donorName: donors.fullName,
      donorPhone: donors.phone,
      donorAddress: donors.address,
      donorCity: donors.city,
      siteId: sites.id,
      siteName: sites.name,
      categoryId: donationCategories.id,
      categoryName: donationCategories.name,
      pledgedAmountPaise: pledges.pledgedAmountPaise,
    })
    .from(payments)
    .innerJoin(users, eq(payments.receivedByUserId, users.id))
    .innerJoin(pledges, eq(payments.pledgeId, pledges.id))
    .innerJoin(donors, eq(pledges.donorId, donors.id))
    .innerJoin(
      donationCategories,
      eq(pledges.categoryId, donationCategories.id)
    )
    .innerJoin(sites, eq(donationCategories.siteId, sites.id))
    .where(and(eq(payments.id, paymentId), isNull(payments.deletedAt)))
    .limit(1);

  if (!row) return null;

  return {
    ...row,
    voidedAt: row.voidedAt ? row.voidedAt.toISOString() : null,
  };
}
