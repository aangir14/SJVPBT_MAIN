import Link from "next/link";
import { ArrowRight, Building2, CheckCircle2, FileSpreadsheet, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { APP_CONFIG, UI_LABELS } from "@/config/app";
import { getSessionUser } from "@/lib/auth";

export default async function LandingPage() {
  const sessionUser = await getSessionUser();

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-amber-50/40 via-background to-background">
      <header className="border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2 font-semibold text-foreground">
            <Building2 className="h-5 w-5 text-primary" />
            <span>{APP_CONFIG.name}</span>
          </div>
          <Button asChild size="sm" variant={sessionUser ? "default" : "outline"}>
            <Link href={sessionUser ? "/sites" : "/login"}>
              {sessionUser ? "Open Register" : UI_LABELS.nav.login}
            </Link>
          </Button>
        </div>
      </header>

      <main className="flex-1 mx-auto flex w-full max-w-5xl flex-col justify-center px-4 py-16 sm:px-6">
        <div className="max-w-2xl space-y-6">
          <p className="inline-flex items-center rounded-full border bg-muted/60 px-3 py-1 text-xs font-medium text-muted-foreground">
            {APP_CONFIG.organizationPlaceholder}
          </p>

          <div className="space-y-3">
            <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              {APP_CONFIG.name}
            </h1>
            <p className="text-lg font-medium text-foreground/80">
              {APP_CONFIG.tagline}
            </p>
            <p className="text-base leading-relaxed text-muted-foreground">
              {APP_CONFIG.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {sessionUser ? (
              <Button asChild size="lg" className="gap-2">
                <Link href="/sites">
                  Continue to Sites
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <Button asChild size="lg" className="gap-2">
                <Link href="/login">
                  {UI_LABELS.nav.login}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            )}
          </div>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-3">
          <Card className="bg-card/70">
            <CardContent className="pt-6 space-y-2">
              <Layers className="h-5 w-5 text-primary" />
              <h2 className="font-medium text-foreground">
                Sites & Categories
              </h2>
              <p className="text-sm text-muted-foreground">
                Track fundraising targets, pledged commitments, and collections
                across every temple project and category.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-card/70">
            <CardContent className="pt-6 space-y-2">
              <FileSpreadsheet className="h-5 w-5 text-primary" />
              <h2 className="font-medium text-foreground">
                Donor Pledges & Balances
              </h2>
              <p className="text-sm text-muted-foreground">
                Search donors by name, phone, or city and see live pending,
                partial, completed, and overdue statuses.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-card/70">
            <CardContent className="pt-6 space-y-2">
              <CheckCircle2 className="h-5 w-5 text-primary" />
              <h2 className="font-medium text-foreground">
                Installments & Receipt Nos.
              </h2>
              <p className="text-sm text-muted-foreground">
                Record cash, cheque, UPI, or bank transfer installments alongside
                manual receipt book numbers and an audit trail.
              </p>
            </CardContent>
          </Card>
        </div>
      </main>

      <footer className="border-t py-5 text-center text-xs text-muted-foreground">
        Internal Staff Tool · Demo Environment
      </footer>
    </div>
  );
}
