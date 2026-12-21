import type { NextConfig } from "next";

/** The NestJS API, as reached from the Next server (never from the browser). */
const API_INTERNAL_URL = (process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Extra hosts allowed to load the dev server (e.g. Tailscale/LAN IPs), comma separated.
  allowedDevOrigins: process.env.DEV_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean),
  // One origin for UI and API: the session cookie stays first-party and only
  // this server's port needs to be exposed (Tailscale Funnel → :3000).
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_INTERNAL_URL}/:path*` }];
  },
  experimental: {
    // Default is 30 s of silence; answers from a large local model and big
    // uploads (OCR starts after the upload) can take longer than that.
    proxyTimeout: 10 * 60_000,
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
