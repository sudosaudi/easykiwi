import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// The unit tests are pure functions, so they run in Node with no browser.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
