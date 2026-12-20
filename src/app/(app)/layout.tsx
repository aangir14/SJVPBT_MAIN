import type { ReactNode } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { requireUser } from "@/lib/auth";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Redirects to /login if there is no valid active session.
  const user = await requireUser("read", true);

  return (
    <div className="min-h-screen flex flex-col bg-muted/20">
      <AppHeader user={user} />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
