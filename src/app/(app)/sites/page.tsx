import { SitesListView } from "@/components/sites/sites-list-view";
import { requireUser } from "@/lib/auth";
import { canCreateSite } from "@/lib/permissions";
import { listSitesWithStats } from "@/server/sites";

export default async function SitesPage() {
  const user = await requireUser("read", true);
  const sites = await listSitesWithStats();

  return <SitesListView sites={sites} canCreate={canCreateSite(user)} />;
}
