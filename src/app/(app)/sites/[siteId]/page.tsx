import { notFound } from "next/navigation";
import { SiteDetailView } from "@/components/sites/site-detail-view";
import { requireAuth } from "@/lib/auth";
import {
  canCreateCategory,
  canDeleteSite,
  canEditSite,
} from "@/lib/permissions";
import { getSiteDetail } from "@/server/sites";

export default async function SiteDetailPage({
  params,
}: {
  params: Promise<{ siteId: string }>;
}) {
  const user = await requireAuth();
  const { siteId } = await params;
  const parsedId = Number(siteId);

  const detail = await getSiteDetail(parsedId);
  if (!detail) {
    notFound();
  }

  return (
    <SiteDetailView
      site={detail.site}
      categories={detail.categories}
      canEditSite={canEditSite(user)}
      canDeleteSite={canDeleteSite(user)}
      canCreateCategory={canCreateCategory(user)}
    />
  );
}
