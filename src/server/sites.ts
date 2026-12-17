"use server";

import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { revalidatePath } from "next/cache";
import type { CategoryStatus, SiteStatus } from "@/config/app";
import {
  db,
  dbRead,
  donationCategories,
  donors,
  payments,
  pledges,
  sites,
} from "@/db";
import { writeAuditLog } from "@/lib/audit";
import { requireActionUser, requireAdminUser } from "@/lib/auth";
import {
  CACHE_TAGS,
  DATA_CACHE_TTL_SECONDS,
  invalidateSiteCaches,
} from "@/lib/cache";
import { calculatePaidAndBalance, calculateProgressPercent } from "@/lib/money";
import {
  assertPermission,
  canCreateSite,
  canDeleteSite,
  canEditSite,
} from "@/lib/permissions";
import { siteFormSchema, type SiteFormValues } from "@/lib/validations/sites";

export interface SiteWithStats {
  id: number;
  name: string;
  shortDescription: string | null;
  address: string | null;
  city: string | null;
  status: SiteStatus;
  startDate: string | null;
  notes: string | null;
  categoriesCount: number;
  totalTargetPaise: number;
  totalPledgedPaise: number;
  totalReceivedPaise: number;
  totalOutstandingPaise: number;
  progressPercent: number;
}

export interface CategoryWithStats {
  id: number;
  siteId: number;
  name: string;
  description: string | null;
  targetAmountPaise: number;
  status: CategoryStatus;
  displayOrder: number;
  notes: string | null;
  pledgedPaise: number;
  receivedPaise: number;
  outstandingPaise: number;
  donorCount: number;
  progressPercent: number;
}

export interface SiteDetailData {
  site: SiteWithStats;
  categories: CategoryWithStats[];
}

export interface ActionResponse<T = undefined> {
  success: boolean;
  error?: string;
  data?: T;
}

const getCachedSitesWithStats = unstable_cache(
  async (): Promise<SiteWithStats[]> => {
    const [activeSites, activeCategories, activePledges, paymentSums] =
      await dbRead.batch([
        dbRead
          .select()
          .from(sites)
          .where(isNull(sites.deletedAt))
          .orderBy(asc(sites.id)),
        dbRead
          .select()
          .from(donationCategories)
          .where(isNull(donationCategories.deletedAt)),
        dbRead
          .select({
            id: pledges.id,
            categoryId: pledges.categoryId,
            pledgedAmountPaise: pledges.pledgedAmountPaise,
          })
          .from(pledges)
          .innerJoin(donors, eq(pledges.donorId, donors.id))
          .where(and(isNull(pledges.deletedAt), isNull(donors.deletedAt))),
        dbRead
          .select({
            pledgeId: payments.pledgeId,
            paidPaise: sql<string>`coalesce(sum(${payments.amountPaise}), 0)`,
          })
          .from(payments)
          .where(and(isNull(payments.deletedAt), isNull(payments.voidedAt)))
          .groupBy(payments.pledgeId),
      ]);

    if (activeSites.length === 0) {
      return [];
    }

    const paidByPledgeId = new Map<number, number>();
    for (const row of paymentSums) {
      paidByPledgeId.set(row.pledgeId, Number(row.paidPaise ?? 0));
    }

    const categoryToSite = new Map<number, number>();
    const siteTotals = new Map<
      number,
      {
        categoriesCount: number;
        totalTargetPaise: number;
        totalPledgedPaise: number;
        totalReceivedPaise: number;
        totalOutstandingPaise: number;
      }
    >();

    for (const site of activeSites) {
      siteTotals.set(site.id, {
        categoriesCount: 0,
        totalTargetPaise: 0,
        totalPledgedPaise: 0,
        totalReceivedPaise: 0,
        totalOutstandingPaise: 0,
      });
    }

    for (const cat of activeCategories) {
      categoryToSite.set(cat.id, cat.siteId);
      const bucket = siteTotals.get(cat.siteId);
      if (bucket) {
        bucket.categoriesCount += 1;
        bucket.totalTargetPaise += cat.targetAmountPaise;
      }
    }

    for (const pledge of activePledges) {
      const siteId = categoryToSite.get(pledge.categoryId);
      if (!siteId) continue;
      const bucket = siteTotals.get(siteId);
      if (!bucket) continue;

      const paid = paidByPledgeId.get(pledge.id) ?? 0;
      const { balancePaise } = calculatePaidAndBalance(
        pledge.pledgedAmountPaise,
        [paid]
      );

      bucket.totalPledgedPaise += pledge.pledgedAmountPaise;
      bucket.totalReceivedPaise += paid;
      bucket.totalOutstandingPaise += balancePaise;
    }

    return activeSites.map((site) => {
      const totals = siteTotals.get(site.id)!;
      return {
        id: site.id,
        name: site.name,
        shortDescription: site.shortDescription,
        address: site.address,
        city: site.city,
        status: site.status,
        startDate: site.startDate,
        notes: site.notes,
        ...totals,
        progressPercent: calculateProgressPercent(
          totals.totalReceivedPaise,
          totals.totalTargetPaise
        ),
      };
    });
  },
  ["sites-with-stats"],
  {
    revalidate: DATA_CACHE_TTL_SECONDS,
    tags: [CACHE_TAGS.sites],
  }
);

/**
 * Lists all active sites with rolled-up target, pledged, received, and progress.
 */
export async function listSitesWithStats(): Promise<SiteWithStats[]> {
  await requireActionUser();
  return getCachedSitesWithStats();
}

async function fetchCachedSiteDetail(
  siteId: number
): Promise<SiteDetailData | null> {
  return unstable_cache(
    async (): Promise<SiteDetailData | null> => {
      const [siteRows, categories, activePledges, paymentSums] =
        await dbRead.batch([
          dbRead
            .select()
            .from(sites)
            .where(and(eq(sites.id, siteId), isNull(sites.deletedAt)))
            .limit(1),
          dbRead
            .select()
            .from(donationCategories)
            .where(
              and(
                eq(donationCategories.siteId, siteId),
                isNull(donationCategories.deletedAt)
              )
            )
            .orderBy(
              asc(donationCategories.displayOrder),
              asc(donationCategories.id)
            ),
          dbRead
            .select({
              id: pledges.id,
              categoryId: pledges.categoryId,
              pledgedAmountPaise: pledges.pledgedAmountPaise,
            })
            .from(pledges)
            .innerJoin(
              donationCategories,
              eq(pledges.categoryId, donationCategories.id)
            )
            .innerJoin(donors, eq(pledges.donorId, donors.id))
            .where(
              and(
                eq(donationCategories.siteId, siteId),
                isNull(donationCategories.deletedAt),
                isNull(pledges.deletedAt),
                isNull(donors.deletedAt)
              )
            ),
          dbRead
            .select({
              pledgeId: payments.pledgeId,
              paidPaise: sql<string>`coalesce(sum(${payments.amountPaise}), 0)`,
            })
            .from(payments)
            .innerJoin(pledges, eq(payments.pledgeId, pledges.id))
            .innerJoin(
              donationCategories,
              eq(pledges.categoryId, donationCategories.id)
            )
            .where(
              and(
                eq(donationCategories.siteId, siteId),
                isNull(donationCategories.deletedAt),
                isNull(pledges.deletedAt),
                isNull(payments.deletedAt),
                isNull(payments.voidedAt)
              )
            )
            .groupBy(payments.pledgeId),
        ]);

      const site = siteRows[0];
      if (!site) {
        return null;
      }

      const paidByPledgeId = new Map<number, number>();
      for (const row of paymentSums) {
        paidByPledgeId.set(row.pledgeId, Number(row.paidPaise ?? 0));
      }

      const categoryAgg = new Map<
        number,
        {
          pledgedPaise: number;
          receivedPaise: number;
          outstandingPaise: number;
          donorCount: number;
        }
      >();

      for (const cat of categories) {
        categoryAgg.set(cat.id, {
          pledgedPaise: 0,
          receivedPaise: 0,
          outstandingPaise: 0,
          donorCount: 0,
        });
      }

      for (const pledge of activePledges) {
        const agg = categoryAgg.get(pledge.categoryId);
        if (!agg) continue;

        const paid = paidByPledgeId.get(pledge.id) ?? 0;
        const { balancePaise } = calculatePaidAndBalance(
          pledge.pledgedAmountPaise,
          [paid]
        );

        agg.pledgedPaise += pledge.pledgedAmountPaise;
        agg.receivedPaise += paid;
        agg.outstandingPaise += balancePaise;
        agg.donorCount += 1;
      }

      let totalTargetPaise = 0;
      let totalPledgedPaise = 0;
      let totalReceivedPaise = 0;
      let totalOutstandingPaise = 0;

      const categoryRows: CategoryWithStats[] = categories.map((cat) => {
        const agg = categoryAgg.get(cat.id)!;
        totalTargetPaise += cat.targetAmountPaise;
        totalPledgedPaise += agg.pledgedPaise;
        totalReceivedPaise += agg.receivedPaise;
        totalOutstandingPaise += agg.outstandingPaise;

        return {
          id: cat.id,
          siteId: cat.siteId,
          name: cat.name,
          description: cat.description,
          targetAmountPaise: cat.targetAmountPaise,
          status: cat.status,
          displayOrder: cat.displayOrder,
          notes: cat.notes,
          ...agg,
          progressPercent: calculateProgressPercent(
            agg.receivedPaise,
            cat.targetAmountPaise
          ),
        };
      });

      return {
        site: {
          id: site.id,
          name: site.name,
          shortDescription: site.shortDescription,
          address: site.address,
          city: site.city,
          status: site.status,
          startDate: site.startDate,
          notes: site.notes,
          categoriesCount: categoryRows.length,
          totalTargetPaise,
          totalPledgedPaise,
          totalReceivedPaise,
          totalOutstandingPaise,
          progressPercent: calculateProgressPercent(
            totalReceivedPaise,
            totalTargetPaise
          ),
        },
        categories: categoryRows,
      };
    },
    ["site-detail", String(siteId)],
    {
      revalidate: DATA_CACHE_TTL_SECONDS,
      tags: [CACHE_TAGS.sites, CACHE_TAGS.site(siteId)],
    }
  )();
}

/**
 * Loads a single active site and all its active categories with rolled-up numbers.
 */
export async function getSiteDetail(
  siteId: number
): Promise<SiteDetailData | null> {
  await requireActionUser();

  if (!Number.isInteger(siteId) || siteId <= 0) {
    return null;
  }

  return fetchCachedSiteDetail(siteId);
}

export async function createSiteAction(
  values: SiteFormValues
): Promise<ActionResponse<{ id: number }>> {
  try {
    const user = await requireAdminUser();
    assertPermission(canCreateSite(user));

    const parsed = siteFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid site details.",
      };
    }

    const data = parsed.data;
    const created = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(sites)
        .values({
          name: data.name,
          shortDescription: data.shortDescription || null,
          address: data.address || null,
          city: data.city || null,
          status: data.status,
          startDate: data.startDate || null,
          notes: data.notes || null,
        })
        .returning();

      await writeAuditLog(tx, {
        userId: user.id,
        action: "create",
        entityType: "site",
        entityId: inserted.id,
        before: null,
        after: inserted,
      });

      return inserted;
    });

    invalidateSiteCaches(created.id);
    revalidatePath("/sites");
    return { success: true, data: { id: created.id } };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Could not create site.",
    };
  }
}

export async function updateSiteAction(
  siteId: number,
  values: SiteFormValues
): Promise<ActionResponse> {
  try {
    const user = await requireAdminUser();
    assertPermission(canEditSite(user));

    const parsed = siteFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid site details.",
      };
    }

    const data = parsed.data;
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(sites)
        .where(and(eq(sites.id, siteId), isNull(sites.deletedAt)))
        .limit(1);

      if (!existing) {
        throw new Error("Site not found.");
      }

      const [updated] = await tx
        .update(sites)
        .set({
          name: data.name,
          shortDescription: data.shortDescription || null,
          address: data.address || null,
          city: data.city || null,
          status: data.status,
          startDate: data.startDate || null,
          notes: data.notes || null,
        })
        .where(eq(sites.id, siteId))
        .returning();

      await writeAuditLog(tx, {
        userId: user.id,
        action: "update",
        entityType: "site",
        entityId: siteId,
        before: existing,
        after: updated,
      });
    });

    invalidateSiteCaches(siteId);
    revalidatePath("/sites");
    revalidatePath(`/sites/${siteId}`);
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Could not update site.",
    };
  }
}

export async function softDeleteSiteAction(
  siteId: number
): Promise<ActionResponse> {
  try {
    const user = await requireAdminUser();
    assertPermission(canDeleteSite(user));

    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(sites)
        .where(and(eq(sites.id, siteId), isNull(sites.deletedAt)))
        .limit(1);

      if (!existing) {
        throw new Error("Site not found.");
      }

      const [deleted] = await tx
        .update(sites)
        .set({ deletedAt: new Date() })
        .where(eq(sites.id, siteId))
        .returning();

      await writeAuditLog(tx, {
        userId: user.id,
        action: "soft_delete",
        entityType: "site",
        entityId: siteId,
        before: existing,
        after: deleted,
      });
    });

    invalidateSiteCaches(siteId);
    revalidatePath("/sites");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Could not delete site.",
    };
  }
}
