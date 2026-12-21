import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */

  // Self-contained server bundle for the Docker image (see Dockerfile)
  output: 'standalone',

  serverExternalPackages: ['@react-pdf/renderer']
};

export default nextConfig;
