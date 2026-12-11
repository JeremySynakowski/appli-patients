import { defineConfig } from "vitest/config";

// Tout fichier tests/**/*.test.ts est exécuté : aucune liste à tenir à jour.
export default defineConfig({
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
