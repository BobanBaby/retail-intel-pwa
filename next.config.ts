import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.1.6", "localhost"],
  outputFileTracingRoot: path.join(__dirname, ""),
  experimental: {
    cpus: 1,
  },
};

export default nextConfig;
