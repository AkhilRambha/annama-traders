import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { fileURLToPath } from "node:url";

const adminRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ command }) => ({
  root: adminRoot,
  base: command === "build" ? "/admin/" : "/",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(adminRoot, "../frontend/src"),
    },
  },
  server: {
    host: "::",
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: path.resolve(adminRoot, "../dist/admin"),
    assetsDir: "assets",
    assetsInlineLimit: 0,
    emptyOutDir: false,
  },
}));
