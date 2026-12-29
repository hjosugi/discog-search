# Sideman Album Finder

Sideman Album Finder is a React Router app for searching Discogs releases by performer credit, song title, genre, and local role filters. It is designed for questions like "which albums include Tony Williams as a sideman?" and then lets you inspect release and track-level credits on the detail page.

The app runs on Cloudflare Workers. Search uses the Discogs database search API for broad candidate discovery, then release detail pages verify the tracklist and `extraartists` credits.

## Live site

The address is assigned by Cloudflare on the first deployment. It then appears
on the repository page under **Deployments > production**; see
[Deployment](#deployment) for the secrets that requires.

## Sample URLs

Every search and album page is a plain URL, so results can be bookmarked and
shared. These also appear on the start page. The host below is the local
server; replace it with your deployment's.

| Search | URL |
| --- | --- |
| Albums crediting Tony Williams | <http://localhost:8787/search?credit=Tony+Williams> |
| Tony Williams on drums in the 1960s | <http://localhost:8787/search?credit=Tony+Williams&role=drums&decade=1960> |
| Albums with the track "Nefertiti" | <http://localhost:8787/search?song=Nefertiti> |
| Herbie Hancock on "Maiden Voyage" | <http://localhost:8787/search?credit=Herbie+Hancock&song=Maiden+Voyage> |
| Jazz LPs released in Japan, oldest first | <http://localhost:8787/search?genre=Jazz&country=Japan&format=LP&sort=year_asc> |

| Page | Path |
| --- | --- |
| Album by Discogs release id | `/search/<release id>?kind=release` |
| Album by Discogs master id | `/search/<master id>` |
| One track of an album | `/search/<release id>?kind=release&track=A1` |
| Favorites | `/favorites` |

Search parameters: `credit`, `song`, `genre` (at least one of these), `role`,
`year` (`1968`) or `decade` (`1960`), `country`, `format`, `sort`
(`year_desc`, `year_asc`), and `page`.

## Stack

- React 19 and React Router v8 Framework Mode (SPA)
- Elysia 1.4 API routes with Eden Treaty client calls
- TypeScript 6 in strict mode, with es-toolkit for functional helpers
- English and Japanese UI (`app/i18n/`), chosen from the header selector or the browser languages
- Chakra UI v2 as the only styling system (theme and semantic color tokens in `app/theme.ts`)
- Cloudflare Workers and `wrangler`
- Bun 1.4.5+, Node.js 22.22+
- Vitest for unit tests and Playwright for a mocked end-to-end search flow
- ESLint 9 flat config (`eslint.config.js`) with typescript-eslint v8

## Setup

Install dependencies:

```sh
bun install
```

Create local environment files from the example:

```sh
cp .env.example .env
cp .env.example .dev.vars
```

Set at least one Discogs authentication style:

```sh
DISCOGS_TOKEN=your-discogs-token
```

or:

```sh
DISCOGS_API_KEY=your-discogs-key
DISCOGS_API_SECRET=your-discogs-secret
```

`DISCOGS_TOKEN` is the preferred path and is also the secret expected by the deploy workflow.

## Development

Start the local dev server:

```sh
bun run dev
```

This builds the SPA assets and starts `wrangler dev` against `wrangler.jsonc`.

To see frontend edits without rebuilding, keep `bun run dev` running and start
Vite in a second terminal. It serves the pages with hot reload and forwards
`/api` to the Worker:

```sh
bun run dev:vite
```

Run the checks used by CI. `typecheck` comes first because it generates types
that `lint` needs:

```sh
bun run typecheck
bun run lint
bun run test
bun run build
```

CI also runs the Playwright tests against a mock Discogs API. To run them
locally:

```sh
bun x playwright install chromium
bun run test:e2e
```

Generate Cloudflare Worker binding types when `wrangler.jsonc` changes:

```sh
bun run cf-typegen
```

Preview a production build locally:

```sh
bun run preview
```

## Deployment

Deploy manually from a configured local environment:

```sh
bun run deploy
```

GitHub Actions runs `typecheck`, `lint`, `test`, `build`, and the Playwright tests on pull requests and pushes to `main`, and `bun audit` weekly and whenever dependencies change. The deploy workflow runs after the `CI` workflow succeeds on `main`, then deploys with `cloudflare/wrangler-action` when these repository secrets are configured:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `DISCOGS_TOKEN`

Without them the workflow succeeds with a warning and deploys nothing.

### Running cost

Cloudflare bills Worker invocations, but not requests for static assets. Pages,
scripts, and images are therefore served without starting the Worker
(`run_worker_first` in `wrangler.jsonc`), and only `/api/*` runs it. Browsers
reuse search responses for 5 minutes and album responses for 30, and each
client is limited to about 120 API calls per minute.

### Optional: global Discogs cache (Workers KV)

Discogs responses are cached (searches for 10 minutes, albums for 60) and a
429 cooldown is shared between Worker isolates. Without extra configuration the Worker uses the
Cache API (`caches.default`), which is shared by all isolates in one Cloudflare
data center and needs no binding. For a cache shared across all data centers,
create a KV namespace and bind it as `DISCOGS_CACHE`:

```sh
bun x wrangler kv namespace create DISCOGS_CACHE
```

Then add the returned id to `wrangler.jsonc`:

```jsonc
"kv_namespaces": [
  { "binding": "DISCOGS_CACHE", "id": "<namespace id>" }
]
```

When the binding exists it is used instead of the Cache API. KV writes take up
to about a minute to propagate between data centers, so the cooldown is
eventually consistent across regions.

## Discogs API Notes

Discogs search is rate-limited. The Discogs layer in `app/server/discogs/` reads Worker env bindings, adds authentication, caches responses in isolate memory plus a shared store (Workers KV when bound, otherwise the Cache API), coalesces duplicate in-flight requests, applies a short cooldown after HTTP 429 responses (surfaced as `DiscogsRateLimitError`), and validates every payload against a TypeBox schema before the API uses it.

The app uses Discogs database search filters such as `credit`, `track`, `genre`, and `type=release`. Role filters like `drums` or `bass` are local detail-page filters over loaded `extraartists.role` values because Discogs public search does not expose a stable instrument-role filter.

When deploying or presenting results, keep Discogs attribution visible in the product UI and link users back to the source release when possible.

## Documentation

- [Architecture](docs/architecture.md): search flow, request model, ranking, detail flow, caching, and security.
- [Explanation](docs/explanation.md): Japanese project notes covering terminology, search behavior, ranking, detail pages, and caching.
- [React Router](docs/react-router.md): version 8 setup and compatibility notes.
- [Dependency policy](docs/dependencies.md): toolchain versions, supply-chain protection, held-back upgrades, and the update cadence.

## License

0BSD. You can use, copy, modify, and distribute this project for almost any purpose.
