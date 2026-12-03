import { defineConfig } from "vitest/config";

// Kept separate from vite.config.ts so unit tests run in plain Node without the
// Cloudflare and React plugins.
export default defineConfig({
  test: { include: ["test/**/*.test.ts"], environment: "node" },
});
