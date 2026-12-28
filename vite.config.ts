import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { copyFileSync, mkdirSync } from "node:fs";
import { localApi } from "./server/api";
mkdirSync("public/engine", { recursive: true });
for (const ext of ["js", "wasm"])
  copyFileSync(
    "node_modules/stockfish/bin/stockfish-19-lite-single." + ext,
    "public/engine/stockfish." + ext,
  );
copyFileSync("node_modules/stockfish/Copying.txt", "public/engine/COPYING.txt");
export default defineConfig({
  optimizeDeps: { include: ["chess-openings-graph", "recharts"] },
  plugins: [
    react(),
    tailwind(),
    {
      name: "chess-imports",
      configureServer(server) {
        server.middlewares.use(localApi);
      },
      configurePreviewServer(server) {
        server.middlewares.use(localApi);
      },
    },
  ],
  server: {
    watch: { ignored: ["**/.local/**"] },
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/chess_com_games_pgn/**",
        "**/.local/**",
      ],
    },
  },
  test: { include: ["tests/*.test.ts"] },
});
