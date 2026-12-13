import fs from "node:fs";
import path from "node:path";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Sync the single-source-of-truth docs/USER_DOCS.json before Turbopack / OpenNext build.
const masterDocsPath = path.resolve(__dirname, "../../docs/USER_DOCS.json");
const generatedDocsPath = path.resolve(__dirname, "src/config/user-docs.generated.json");
if (fs.existsSync(masterDocsPath)) {
  const source = fs.readFileSync(masterDocsPath, "utf8");
  const existing = fs.existsSync(generatedDocsPath) ? fs.readFileSync(generatedDocsPath, "utf8") : null;
  if (existing !== source) {
    fs.writeFileSync(generatedDocsPath, source, "utf8");
  }
}

if (process.env.NODE_ENV === "development") {
  initOpenNextCloudflareForDev();
}

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  experimental: { authInterrupts: true },
  images: { unoptimized: true },
  // Bundle the sanitizer's PostCSS dependency into the Worker.
  transpilePackages: ["postcss"],
  async redirects() {
    return [{ source: "/", destination: "/en", permanent: false }];
  },
};

export default withNextIntl(nextConfig);
