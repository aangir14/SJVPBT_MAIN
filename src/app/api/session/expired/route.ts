import { clearCookie, getSession } from "@/lib/auth/session";

// Server Components cannot change cookies. Re-check before expiring a stale one.
export async function GET() {
  if (!(await getSession())) await clearCookie();
  return new Response(null, {
    status: 303,
    headers: { Location: "/login", "Cache-Control": "no-store" },
  });
}
