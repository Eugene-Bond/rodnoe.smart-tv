import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL("./apps/tv-web/", import.meta.url)),
  base: "./",
  plugins: [react()],
  build: {
    emptyOutDir: true,
    target: "chrome79",
    cssTarget: "chrome79",
  },
});
