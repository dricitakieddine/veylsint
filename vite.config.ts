import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  base: process.env.VITE_BASE_PATH || "/",
  plugins: [react(), tailwindcss()],
  build: {
    // esnext + terser avoids a Windows esbuild render-chunk temp-file cleanup
    // failure ("Access is denied") that only occurs on the large final chunk.
    target: "esnext",
    minify: "terser",
    cssCodeSplit: true,
  },
});
