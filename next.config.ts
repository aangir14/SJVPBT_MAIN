import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path((?:sites|receipts|login|change-password|admin|api).*)", headers: [
      { key: "Cache-Control", value: "private, no-store" },
    ] }];
  },
  experimental: { authInterrupts: true },
  // Keep native Argon2 bindings external so Turbopack/Webpack does not try to bundle .node binaries.
  serverExternalPackages: ["@node-rs/argon2"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
