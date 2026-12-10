import type { NextConfig } from "next";

const cloudflareWorkers = process.env.CLOUDFLARE_WORKERS === "1";
const backendUrl = (
  process.env.RELAY_BACKEND_URL ??
  (cloudflareWorkers ? "https://campus-relay-backend.onrender.com" : "http://127.0.0.1:8000")
).replace(/\/$/, "");

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_RELAY_BACKEND_URL: backendUrl,
  },
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: backendUrl + "/api/v1/:path*" }];
  },
  cacheComponents: cloudflareWorkers ? false : true,
  partialPrefetching: cloudflareWorkers ? false : true,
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
