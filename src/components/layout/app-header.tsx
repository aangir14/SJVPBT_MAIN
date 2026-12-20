import Link from "next/link";
import { Building2, LogOut } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { APP_CONFIG, UI_LABELS, USER_ROLE_LABELS } from "@/config/app";
import type { AuthUser } from "@/lib/permissions";
import { logoutAction } from "@/server/auth";

interface AppHeaderProps {
  user: AuthUser;
}

export function AppHeader({ user }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 print:hidden">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link
            href="/sites"
            className="flex items-center gap-2 font-semibold tracking-tight text-foreground hover:opacity-90 transition-opacity"
          >
            <Building2 className="h-5 w-5 text-primary" />
            <span className="truncate">{APP_CONFIG.shortName}</span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden sm:flex items-center gap-1"
          >
            <Link
              href="/sites"
              className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              {UI_LABELS.nav.sites}
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="hidden sm:inline font-medium text-foreground">
              {user.displayName}
            </span>
            <Badge
              variant={user.role === "admin" ? "default" : "secondary"}
              className="text-xs font-medium"
            >
              {USER_ROLE_LABELS[user.role]}
            </Badge>
          </div>

          <details className="relative text-sm">
            <summary className="cursor-pointer">Account</summary>
            <div className="absolute right-0 mt-2 grid min-w-44 gap-3 rounded-lg border bg-card p-4 shadow">
              <Link href="/change-password">Change password</Link>
              {user.role === "admin" && (
                <>
                  <Link href="/admin/users" prefetch={false}>
                    Users
                  </Link>
                  <Link href="/admin/audit" prefetch={false}>
                    Audit log
                  </Link>
                  <Link href="/admin/system" prefetch={false}>
                    System
                  </Link>
                  <a href="/api/export">Export CSV</a>
                </>
              )}
            </div>
          </details>
          <form action={logoutAction}>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="gap-1.5"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{UI_LABELS.nav.logout}</span>
            </Button>
          </form>
        </div>
      </div>
    </header>
  );
}
