import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// EasyKiwi is a static single-page app: it talks to the public KiwiSDR
// receiver directory and to individual receivers straight from the browser,
// so there is no server route to configure here.
export default defineConfig({
  plugins: [react()],
  base: "./",
  build: {
    target: "es2022",
    outDir: "dist",
    sourcemap: true,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
