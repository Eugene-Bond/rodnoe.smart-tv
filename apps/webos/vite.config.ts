import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// A classic script and relative asset paths work with the packaged file origin.
export default defineConfig({
  root: fileURLToPath(new URL("../tv-web/", import.meta.url)),
  base: "./",
  plugins: [react()],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir: "../../dist/webos",
    emptyOutDir: true,
    target: "chrome79",
    cssTarget: "chrome79",
    lib: {
      entry: fileURLToPath(new URL("../tv-web/src/main.tsx", import.meta.url)),
      name: "RodnoeTV",
      formats: ["iife"],
      fileName: () => "app.js",
      cssFileName: "app",
    },
  },
});
