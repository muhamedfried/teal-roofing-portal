import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
