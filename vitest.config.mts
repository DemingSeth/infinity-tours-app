import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests for small pure helpers (npm test). Database rules are checked by
// supabase/tests/*.sql instead.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    include: ["lib/**/__tests__/**/*.test.ts"],
    environment: "node",
  },
});
