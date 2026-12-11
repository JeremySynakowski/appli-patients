import { defineConfig } from "vitest/config";

// Tout fichier tests/**/*.test.ts est exécuté : aucune liste à tenir à jour.
export default defineConfig({
  // Les calculs de clés (code, sauvegarde) sont volontairement lents.
  test: { include: ["tests/**/*.test.ts"], environment: "node", testTimeout: 20_000 },
});
