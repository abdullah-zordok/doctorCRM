import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Small font files stay files: the security policy refuses fonts written inside the CSS.
  build: { assetsInlineLimit: 0 },
  server: { port: 5180, strictPort: true, proxy: { "/api": `http://127.0.0.1:${process.env.API_PORT ?? 4010}` } },
  preview: { port: 5181, strictPort: true, proxy: { "/api": `http://127.0.0.1:${process.env.API_PORT ?? 4010}` } },
  test: { include: ["tests/**/*.test.ts"], testTimeout: 30_000, hookTimeout: 60_000 }
});
