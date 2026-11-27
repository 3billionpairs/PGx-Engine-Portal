import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Uploaded gVCFs (up to 4 MB a batch) reach the server in one request. Vercel itself refuses
  // requests over 4.5 MB, so this matches that.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  // Every page is per-lab data, so pages render on each request.
  // Files read from disk at runtime, which the bundler can't see: the mock LIMS's gVCFs and the
  // sample report, and (only where reports are signed or downloaded) the compressed Chrome that
  // src/lib/pdf.ts unpacks to print PDFs.
  outputFileTracingIncludes: {
    "/**": ["./src/lib/mock/**"],
    "/{reports,batches}/**": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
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
