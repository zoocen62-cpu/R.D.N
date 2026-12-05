import type { NextConfig } from "next";

const config: NextConfig = {
  outputFileTracingExcludes: {
    "/api/route-conditions": [".venv-step08/**", "scripts/road-data/**"],
  },
  async headers() {
    return [{
      source: "/sw.js",
      headers: [
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "X-Content-Type-Options", value: "nosniff" },
      ],
    }];
  },
};

export default config;
