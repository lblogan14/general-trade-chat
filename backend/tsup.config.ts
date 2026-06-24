import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    "scheduler/run-once": "src/scheduler/run-once.ts",
    "persistence/migrate": "src/persistence/migrate.ts",
  },
  format: ["esm"],
  target: "node22",
  platform: "node",
  outDir: "dist",
  sourcemap: true,
  clean: true,
  // Bundle the workspace `@gtas/shared` source into the output; keep node_modules external.
  noExternal: ["@gtas/shared"],
});
