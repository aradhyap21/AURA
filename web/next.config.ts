import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The http-mode e2e build bakes in different NEXT_PUBLIC_* values, so it gets its own output directory.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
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
