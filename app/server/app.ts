import { Elysia, t } from "elysia"
import { CloudflareAdapter } from "elysia/adapter/cloudflare-worker"
import { mapValues } from "es-toolkit"

import {
  API_ERROR_CODES,
  API_ERRORS,
  toApiErrorBody,
  type ApiErrorStatus,
} from "../utils/apiErrors"
import type { LegacyField, SearchField } from "../utils/searchState"
import {
  getMasterVersionsApiData,
  getReleaseApiData,
  getSearchApiData,
  getSuggestionsApiData,
  type MasterVersionsApiData,
  type ReleaseApiData,
  type SearchApiData,
  type SuggestionApiData,
} from "./data"
import { discogsPlugin, type DiscogsCacheEnv, type DiscogsEnv } from "./discogs"
import { isUnexpectedError, toApiErrorCode } from "./errors"
import { API_HEADERS } from "./securityHeaders"

export type ServerEnv = DiscogsEnv &
  DiscogsCacheEnv & {
    API_RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> }
  }

const RATE_LIMIT_PERIOD_SECONDS = 60
/** Long enough for any real query, short enough to keep cache keys small. */
const MAX_TEXT_LENGTH = 200

const text = t.Optional(t.String({ maxLength: MAX_TEXT_LENGTH }))
const matching = (pattern: string) => t.Optional(t.String({ pattern, maxLength: 10 }))
const kind = matching("^(|master|release)$")
const page = matching("^(|[1-9][0-9]{0,3})$")
const id = t.Object({ id: t.String({ pattern: "^[1-9][0-9]{0,9}$" }) })

const searchFields = {
  credit: text,
  person: text,
  song: text,
  q: text,
  artist: text,
  genre: text,
  role: text,
  year: matching("^(|[0-9]{4})$"),
  decade: matching("^(|[0-9]{4}s?)$"),
  country: text,
  format: text,
  sort: matching("^(|relevance|year_desc|year_asc)$"),
} satisfies Record<SearchField | LegacyField, unknown>

const searchQuery = t.Object({ ...searchFields, page, kind, track: text })
/** The album page only carries the search along, so odd values are harmless. */
const albumQuery = t.Object({
  ...mapValues(searchFields, () => text),
  page: text,
  track: text,
  kind,
})

/**
 * Types a response for the Eden client without checking it again at runtime:
 * Discogs payloads were already validated and trimmed when they were fetched.
 */
const typed = <T>() => t.Unsafe<T>(t.Any())

const errorBody = t.Object({
  error: t.String(),
  code: t.UnionEnum(API_ERROR_CODES),
})
const errorResponses = {
  404: errorBody,
  422: errorBody,
  429: errorBody,
  500: errorBody,
  502: errorBody,
} satisfies Record<ApiErrorStatus, typeof errorBody>

/** Repeat visits within this time are answered by the browser cache. */
const cacheFor = (seconds: number) => ({
  "Cache-Control": `public, max-age=${seconds}`,
})
const NO_STORE = { "Cache-Control": "no-store" }
const SEARCH_CACHE = cacheFor(5 * 60)
const ALBUM_CACHE = cacheFor(30 * 60)

export function createServerApp(env: ServerEnv = {}) {
  return new Elysia({
    aot: false,
    adapter: CloudflareAdapter,
    normalize: "typebox",
  })
    .use(discogsPlugin(env))
    .onRequest(async ({ request, set, status }) => {
      Object.assign(set.headers, API_HEADERS, NO_STORE)

      if (await isRateLimited(env, request)) {
        set.headers["Retry-After"] = String(RATE_LIMIT_PERIOD_SECONDS)
        return status(429, toApiErrorBody("too_many_requests"))
      }
    })
    .onError(({ code, error, set, status }) => {
      Object.assign(set.headers, API_HEADERS, NO_STORE)
      const errorCode =
        code === "VALIDATION"
          ? "bad_request"
          : code === "NOT_FOUND"
            ? "not_found"
            : toApiErrorCode(error)

      if (code !== "VALIDATION" && code !== "NOT_FOUND" && isUnexpectedError(errorCode)) {
        console.error(`API error (${errorCode}):`, error)
      }
      return status(API_ERRORS[errorCode].status, toApiErrorBody(errorCode))
    })
    .get(
      "/api/search",
      async ({ query, discogs, set }) => {
        const data = await getSearchApiData(toSearchParams(query), discogs)
        // A partial result must not outlive the rate limit that caused it.
        if (!data.errorCode) Object.assign(set.headers, SEARCH_CACHE)
        return data
      },
      {
        query: searchQuery,
        response: { 200: typed<SearchApiData>(), ...errorResponses },
      }
    )
    .get(
      "/api/suggestions",
      async ({ query, discogs, set }) => {
        const data = await getSuggestionsApiData(toSearchParams(query), discogs)
        Object.assign(set.headers, SEARCH_CACHE)
        return data
      },
      {
        query: t.Object(searchFields),
        response: { 200: typed<SuggestionApiData>(), ...errorResponses },
      }
    )
    .get(
      "/api/releases/:id",
      async ({ params, query, discogs, set }) => {
        const data = await getReleaseApiData(
          Number(params.id),
          toSearchParams(query),
          discogs
        )
        Object.assign(set.headers, ALBUM_CACHE)
        return data
      },
      {
        params: id,
        query: albumQuery,
        response: { 200: typed<ReleaseApiData>(), ...errorResponses },
      }
    )
    .get(
      "/api/masters/:id/versions",
      async ({ params, query, discogs, set }) => {
        const data = await getMasterVersionsApiData(
          Number(params.id),
          Number(query.page || 1),
          discogs
        )
        Object.assign(set.headers, ALBUM_CACHE)
        return data
      },
      {
        params: id,
        query: t.Object({ page }),
        response: { 200: typed<MasterVersionsApiData>(), ...errorResponses },
      }
    )
}

export type App = ReturnType<typeof createServerApp>

async function isRateLimited({ API_RATE_LIMITER: limiter }: ServerEnv, request: Request) {
  const key = request.headers.get("CF-Connecting-IP")
  if (!limiter || !key) return false
  return !(await limiter.limit({ key })).success
}

const toSearchParams = (query: Readonly<Record<string, string | undefined>>) =>
  new URLSearchParams(
    Object.entries(query).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, value]]
    )
  )
