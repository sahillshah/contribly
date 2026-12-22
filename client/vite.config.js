import { defineConfig } from "vite";
export default defineConfig(({ mode }) => ({
  server: { proxy: { "/api": "http://localhost:5000" } },
  build:
    mode === "standalone"
      ? {
          outDir: "dist-standalone",
          rollupOptions: { output: { inlineDynamicImports: true } },
        }
      : {},
}));
