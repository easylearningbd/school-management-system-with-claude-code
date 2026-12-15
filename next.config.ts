import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // CLAUDE.md is the only agent instruction file: stop `next dev` from
  // writing an AGENTS.md (docs rules and upgrade-reminder blocks).
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Server actions take 1 MB by default. The guardian form sends up to
    // three 2 MB images (BR-G5) with its fields. The proxy buffers bodies up
    // to proxyClientMaxBodySize, 10 MB by default, so it needs no change.
    serverActions: {
      bodySizeLimit: "7mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Temporary (307), not permanent: "/" becomes the public home page in a
  // later phase, and browsers cache permanent redirects.
  async redirects() {
    return [
      { source: "/", destination: "/login", permanent: false },
      { source: "/admin", destination: "/admin/dashboard", permanent: false },
      {
        source: "/teacher",
        destination: "/teacher/dashboard",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
