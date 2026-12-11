import { build } from "esbuild";

const commun = { bundle: true, platform: "node", target: "node24", external: ["electron"] };

await build({ ...commun, entryPoints: ["src/main/main.ts"], format: "esm", outfile: "dist/main/main.js" });
// Un preload isolé (sandbox) doit être au format CommonJS.
await build({ ...commun, entryPoints: ["src/main/preload.ts"], format: "cjs", outfile: "dist/main/preload.cjs" });
