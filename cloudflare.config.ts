import { bindings, defineConfig, exports } from "cf/config";

export default defineConfig({
  worker: {
    name: "pling",
    compatibilityDate: "2026-10-01",
    entrypoint: "src/server/index.ts",
    observability: {
      enabled: true,
    },
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/parties/*"],
    },
    env: {
      Room: bindings.durableObject({
        worker: "pling",
        exportName: "Room",
      }),
    },
    exports: {
      Room: exports.durableObject({
        storage: "sqlite",
      }),
    },
  },
});
