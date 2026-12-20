import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const nonce = crypto.randomUUID().replaceAll("-", "");
  const dev = process.env.NODE_ENV === "development";
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    dev ? "connect-src 'self' ws: wss:" : "connect-src 'self'",
  ].join("; ");
  const forwarded = new Headers(request.headers);
  if (request.nextUrl.pathname === "/") {
    forwarded.delete("x-action-path");
    return NextResponse.next({ request: { headers: forwarded } });
  }
  forwarded.set("x-action-path", request.nextUrl.pathname);
  forwarded.set("x-nonce", nonce);
  forwarded.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers: forwarded } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: [
    "/",
    "/login",
    "/change-password",
    "/admin/:path*",
    "/sites/:path*",
    "/receipts/:path*",
  ],
};
