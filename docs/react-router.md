# React Router v8

The app uses React Router v8 Framework Mode in SPA mode.

- `react-router.config.ts` only sets `ssr: false`. The former `v8_*` future
  flags are the default behavior in version 8.
- Vite resolves the `~/*` alias from `tsconfig.json`
  (`resolve.tsconfigPaths`), so `vite-tsconfig-paths` is not needed.
- The Cloudflare Vite plugin is not used. Version 8 prerenders `index.html`
  through Vite's preview server, and the plugin replaces both that server and
  the development server with the Worker, which has no pages. Wrangler bundles
  `workers/app.ts` itself, and Vite forwards `/api` to `wrangler dev`.
- Routes use the generated `Route.*` types from `./+types/`.
  `react-router typegen` runs before `tsc` in `bun run typecheck`.
- `clientLoader` functions call the Elysia API through Eden Treaty. Route
  modules never call Discogs.
- `@react-router/node`, `@react-router/serve`, and `isbot` are not used because
  nothing is rendered on a server at runtime.

Changelog: <https://reactrouter.com/changelog>
