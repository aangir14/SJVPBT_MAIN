import { updateTag } from "next/cache";

export const CACHE_TAGS = {
  sites: "sites-data",
  site: (siteId: number) => `site:${siteId}`,
  category: (categoryId: number) => `category:${categoryId}`,
  donors: "donors",
  pledge: (pledgeId: number) => `pledge:${pledgeId}`,
  session: (tokenHash: string) => `session:${tokenHash}`,
} as const;

/**
 * 2-minute cache TTL for read views; mutations immediately call `updateTag()`
 * for read-your-own-writes while keeping normal page browsing free of Neon hits.
 */
export const DATA_CACHE_TTL_SECONDS = 120;
export const SESSION_CACHE_TTL_SECONDS = 60;

export function invalidateSiteCaches(siteId?: number): void {
  updateTag(CACHE_TAGS.sites);
  if (siteId) {
    updateTag(CACHE_TAGS.site(siteId));
  }
}

export function invalidateCategoryCaches(params: {
  siteId?: number;
  categoryId?: number;
  pledgeId?: number;
  includeDonors?: boolean;
}): void {
  updateTag(CACHE_TAGS.sites);
  if (params.siteId) {
    updateTag(CACHE_TAGS.site(params.siteId));
  }
  if (params.categoryId) {
    updateTag(CACHE_TAGS.category(params.categoryId));
  }
  if (params.pledgeId) {
    updateTag(CACHE_TAGS.pledge(params.pledgeId));
  }
  if (params.includeDonors) {
    updateTag(CACHE_TAGS.donors);
  }
}
