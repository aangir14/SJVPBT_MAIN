"use server";

import { and, desc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import type { PaymentMode } from "@/config/app";
import {
  db,
  donationCategories,
  donors,
  payments,
  pledges,
  sites,
  users,
} from "@/db";
import { writeAuditLog } from "@/lib/audit";
import { requireActionUser, requireAdminUser } from "@/lib/auth";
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

export async function getPledgeInstallmentsAction(
  pledgeId: number
): Promise<ActionResponse<InstallmentRow[]>> {
  try {
    await requireActionUser();

    if (!Number.isInteger(pledgeId) || pledgeId <= 0) {
      return { success: false, error: "Invalid pledge." };
    }

    const rows = await db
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
      .orderBy(desc(payments.paymentDate), desc(payments.id));

    return {
      success: true,
      data: rows.map((r) => ({
        ...r,
        voidedAt: r.voidedAt ? r.voidedAt.toISOString() : null,
      })),
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Could not load installments.",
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

  const [match] = await db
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

  const [row] = await db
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
