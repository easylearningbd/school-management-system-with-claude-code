import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // CLAUDE.md is the only agent instruction file: stop `next dev` from
  // writing an AGENTS.md (docs rules and upgrade-reminder blocks).
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Server actions take 1 MB by default. The largest form is Student
    // Create / Edit: its files can total 20 MB per save (BR-G5, checked by
    // the form and the action), plus its fields. The proxy buffers request
    // bodies up to proxyClientMaxBodySize (10 MB by default) and would cut a
    // larger one short, so both limits are raised together.
    serverActions: {
      bodySizeLimit: "25mb",
    },
    proxyClientMaxBodySize: "25mb",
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
