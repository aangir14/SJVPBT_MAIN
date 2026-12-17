import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
