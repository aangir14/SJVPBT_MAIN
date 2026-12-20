import "server-only";
import { headers } from "next/headers";
import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import {
  type DbClient,
  sites,
  donationCategories,
  pledges,
  donors,
} from "@/db";

export const id = z.number().int().positive().max(2147483647);
export function pathId(value: string) {
  return /^[1-9]\d{0,9}$/.test(value) && id.safeParse(Number(value)).success
    ? Number(value)
    : 0;
}

// The path is context only. The caller must authorize the operation independently.
export async function routeScope() {
  const path = (await headers()).get("x-action-path") ?? "";
  const match = /^\/sites\/(\d+)(?:\/categories\/(\d+))?$/.exec(path);
  if (!match) throw new Error("Invalid route.");
  return {
    site: id.parse(pathId(match[1])),
    category: match[2] ? id.parse(pathId(match[2])) : null,
  };
}

export async function checkPledge(
  tx: Pick<DbClient, "select">,
  pledgeId: number,
  donorId?: number,
) {
  const scope = await routeScope();
  const [row] = await tx
    .select({ id: pledges.id })
    .from(pledges)
    .innerJoin(
      donationCategories,
      eq(pledges.categoryId, donationCategories.id),
    )
    .innerJoin(sites, eq(sites.id, donationCategories.siteId))
    .innerJoin(donors, eq(donors.id, pledges.donorId))
    .where(
      and(
        eq(pledges.id, id.parse(pledgeId)),
        eq(sites.id, scope.site),
        eq(pledges.categoryId, id.parse(scope.category)),
        donorId === undefined
          ? undefined
          : eq(pledges.donorId, id.parse(donorId)),
        isNull(pledges.deletedAt),
        isNull(sites.deletedAt),
        isNull(donors.deletedAt),
        isNull(donationCategories.deletedAt),
      ),
    )
    .for("update");
  if (!row) throw new Error("Invalid pledge.");
}
