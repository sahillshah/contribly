import { defineConfig } from "vite";
import { readFileSync } from "node:fs";

// Generate a lazy module per season from the existing single data source.
function seasons() {
  const data = JSON.parse(readFileSync(new URL("./src/gsoc.json", import.meta.url), "utf8"));
  return {
    name: "contribly-seasons",
    resolveId(id) {
      if (id === "virtual:seasons" || /^virtual:season-\d{4}$/.test(id)) return "\0" + id;
    },
    load(id) {
      if (id === "\0virtual:seasons") {
        const imports = Object.keys(data).filter(y => /^\d{4}$/.test(y))
          .map(y => y + ':()=>import("virtual:season-' + y + '")');
        return "export default {" + imports.join(",") + "}";
      }
      if (id.startsWith("\0virtual:season-")) return "export default " + JSON.stringify(data[id.slice(-4)]);
    },
  };
}
export default defineConfig(({ mode }) => ({
  plugins: [seasons()],
  server: { proxy: { "/api": "http://localhost:5000" } },
  build:
    mode === "standalone"
      ? {
          outDir: "dist-standalone",
          rollupOptions: { output: { inlineDynamicImports: true } },
        }
      : {},
}));
