import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: "src/interface",
  base: "./",
  plugins: [react()],
  build: { outDir: "../../dist/interface", emptyOutDir: true },
});
