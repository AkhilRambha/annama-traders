import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { fileURLToPath } from "node:url";

const frontendRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: frontendRoot,
  base: "/",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(frontendRoot, "./src"),
    },
  },
  server: { host: "::", port: 8080, strictPort: true },
  build: {
    outDir: path.resolve(frontendRoot, "../dist"),
    assetsDir: "assets",
    assetsInlineLimit: 0,
    emptyOutDir: true,
  },
});
