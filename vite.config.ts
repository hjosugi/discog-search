import { reactRouter } from "@react-router/dev/vite"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [reactRouter()],
  resolve: { tsconfigPaths: true },
  // `bun run dev:vite` only serves the pages. The API comes from the Worker
  // that `bun run dev` runs next to it.
  server: { proxy: { "/api": "http://localhost:8787" } },
})
