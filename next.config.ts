import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Keep a page you've just visited for 60s, so switching back to it is instant.
    // Pages only check who is signed in on the server; their data loads in the browser.
    // Signing in or out clears this (revalidatePath in login/actions.ts).
    staleTimes: { dynamic: 60 },
  },
  // cacheComponents is off for now: almost every page depends on who is signed in.
  // Revisit once the static screens settle (see docs/DECISIONS.md).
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
