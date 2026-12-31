import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/postcss";

// Las pantallas son las mismas de la web: se importan de ../src.
export default defineConfig({
  plugins: [react()],
  css: { postcss: { plugins: [tailwind()] } },
  resolve: { dedupe: ["react", "react-dom"] },
  server: { fs: { allow: [".."] } },
  build: { chunkSizeWarningLimit: 4000 },
});
