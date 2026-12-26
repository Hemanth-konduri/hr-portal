import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Reduce memory usage during dev
  productionBrowserSourceMaps: false,

  webpack: (config, { dev }) => {
    if (dev) {
      // Disable source maps in dev to save memory
      config.devtool = false;

      // Reduce parallelism to save RAM
      config.parallelism = 1;

      // Don't watch node_modules (huge, never changes)
      config.watchOptions = {
        ignored: ["**/node_modules/**", "**/.next/**", "**/.git/**"],
        aggregateTimeout: 500,
        poll: false,
      };
    }
    return config;
  },
};

export default nextConfig;
