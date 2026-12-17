import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UI_LABELS } from "@/config/app";
import { requireAuth } from "@/lib/auth";

export default async function SitesPlaceholderPage() {
  const user = await requireAuth();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {UI_LABELS.sites.pageTitle}
        </h1>
        <p className="text-sm text-muted-foreground">
          Signed in as {user.displayName} ({user.role}).
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Sites list coming in Phase 3</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Authentication and the app shell are active. Next phase builds the
          landing page, sites list, and site detail page.
        </CardContent>
      </Card>
    </div>
  );
}
