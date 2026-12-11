import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfjs-dist", "@prisma/client", "exceljs"],
  experimental: { serverActions: { bodySizeLimit: "25mb" } },
};

export default nextConfig;
