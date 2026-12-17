import { SitesListView } from "@/components/sites/sites-list-view";
import { requireAuth } from "@/lib/auth";
import { canCreateSite } from "@/lib/permissions";
import { listSitesWithStats } from "@/server/sites";

export default async function SitesPage() {
  const user = await requireAuth();
  const sites = await listSitesWithStats();

  return <SitesListView sites={sites} canCreate={canCreateSite(user)} />;
}
