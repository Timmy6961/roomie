import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Allow up to 5 MB receipt photos + form metadata
      bodySizeLimit: "6mb",
    },
  },
};

export default nextConfig;
