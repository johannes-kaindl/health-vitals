import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Die Fachtests der App (auch die zonenabhängigen, in America/New_York) laufen in obsidian-kit; hier steht nur die Verdrahtung.
export default defineConfig({
  test: { environment: "node", pool: "forks" },
  resolve: {
    alias: {
      // Mock-Alias gehoert in vitest, NIE in tsconfig.json (PROF-OBS-08):
      obsidian: fileURLToPath(new URL("./tests/__mocks__/obsidian.ts", import.meta.url)),
    },
  },
});
