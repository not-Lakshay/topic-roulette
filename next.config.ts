import type { NextConfig } from "next";

/** The basic look keeps the same addresses as the new one; the `look` cookie decides which is served. */
const basic: [{ type: "cookie"; key: string; value: string }] = [{ type: "cookie", key: "look", value: "basic" }];

const config: NextConfig = {
  devIndicators: false,
  rewrites: async () => ({
    beforeFiles: [
      { source: "/", has: basic, destination: "/app.html" },
      { source: "/history", has: basic, destination: "/basic/history" },
    ],
    afterFiles: [],
    fallback: [],
  }),
  redirects: async () => [{ source: "/history", missing: basic, destination: "/cloth", permanent: false }],
};
export default config;
