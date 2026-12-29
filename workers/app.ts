import { memoize } from "es-toolkit"

import { createServerApp } from "../app/server/app"

// One app per isolate: `env` is the same object for every request in it.
const getApp = memoize(createServerApp)

// Only `/api/*` gets here. Cloudflare serves files and pages itself; see
// `assets` in wrangler.jsonc.
export default {
  fetch: (request, env) => getApp(env).handle(request),
} satisfies ExportedHandler<Env>
