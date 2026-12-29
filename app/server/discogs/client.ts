import { clamp, isNil } from "es-toolkit"

import {
  createDiscogsCache,
  type DiscogsCacheEnv,
  type DiscogsCacheStore,
} from "./cache"
import {
  DiscogsFetchError,
  DiscogsRateLimitError,
  DiscogsResponseError,
} from "./errors"

export type DiscogsEnv = {
  DISCOGS_API_BASE_URL?: string
  DISCOGS_TOKEN?: string
  DISCOGS_API_KEY?: string
  DISCOGS_API_SECRET?: string
}

export type DiscogsQuery = Readonly<
  Record<string, string | number | null | undefined>
>

/** Ids are numbers, so user input cannot reach any other Discogs path. */
export type DiscogsPath =
  | "database/search"
  | `masters/${number}`
  | `masters/${number}/versions`
  | `releases/${number}`

export type DiscogsRequest<T> = {
  path: DiscogsPath
  query?: DiscogsQuery
  ttlMs: number
  /** Validates the raw JSON. Its result is what gets cached and returned. */
  decode: (value: unknown) => T
}

/**
 * Low-level Discogs HTTP client: authentication, query building, response
 * caching (memory + KV or Cache API), in-flight request coalescing, and the
 * 429 cooldown shared across isolates.
 */
export type DiscogsClient = {
  request<T>(request: DiscogsRequest<T>): Promise<T>
}

const REQUEST_TIMEOUT_MS = 10 * 1000
const RATE_LIMIT_FALLBACK_SECONDS = 30
const RATE_LIMIT_MAX_SECONDS = 5 * 60
const MAX_ERROR_BODY_BYTES = 2048
const DISCOGS_API_BASE_URL = "https://api.discogs.com"

// Coalesces identical in-flight requests inside one isolate.
const isolatePendingRequests = new Map<string, Promise<unknown>>()

export type DiscogsClientOptions = {
  /** Response cache and shared 429 cooldown; see `createDiscogsCache()`. */
  cache?: DiscogsCacheStore
  pending?: Map<string, Promise<unknown>>
}

export function createDiscogsClient(
  env: DiscogsEnv & DiscogsCacheEnv = {},
  {
    cache = createDiscogsCache(env),
    pending = isolatePendingRequests,
  }: DiscogsClientOptions = {}
): DiscogsClient {
  const headers = buildHeaders(env)

  const fetchAndCache = async <T>(
    url: string,
    request: DiscogsRequest<T>
  ): Promise<T> => {
    const response = await fetchFromDiscogs(url, headers)
    if (!response.ok) {
      const error = await toFetchError(response)
      if (error instanceof DiscogsRateLimitError) {
        await cache.setRateLimitedUntil(error.retryAt)
      }
      throw error
    }

    const json: unknown = await response.json().catch((cause: unknown) => {
      throw new DiscogsResponseError(request.path, String(cause))
    })
    const value = request.decode(json)
    await cache.putResponse(url, value, request.ttlMs)
    return value
  }

  return {
    async request<T>(request: DiscogsRequest<T>) {
      const url = buildUrl(env, request)

      // Cached data is served even during a cooldown. Entries were decoded
      // before they were stored under this URL, hence the cast.
      const cached = await cache.getResponse(url)
      if (cached !== undefined) return cached as T

      const rateLimitedUntil = await cache.getRateLimitedUntil()
      if (Date.now() < rateLimitedUntil) {
        throw new DiscogsRateLimitError(rateLimitedUntil)
      }

      const inFlight = pending.get(url)
      if (inFlight) return inFlight as Promise<T>

      const started = fetchAndCache(url, request).finally(() => pending.delete(url))
      pending.set(url, started)
      return started
    },
  }
}

const fetchFromDiscogs = (url: string, headers: Headers) =>
  fetch(url, { headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }).catch(
    (cause: unknown) => {
      throw new DiscogsFetchError(`Discogs could not be reached: ${String(cause)}`, 502)
    }
  )

function buildUrl(
  env: DiscogsEnv,
  { path, query = {} }: Pick<DiscogsRequest<unknown>, "path" | "query">
) {
  const baseUrl = env.DISCOGS_API_BASE_URL || DISCOGS_API_BASE_URL
  const url = new URL(path, `${baseUrl.replace(/\/+$/, "")}/`)
  url.search = new URLSearchParams(
    Object.entries(query).flatMap(([key, value]) =>
      isNil(value) || value === "" ? [] : [[key, String(value)]]
    )
  ).toString()
  return url.toString()
}

function buildHeaders(env: DiscogsEnv) {
  const authorization = getAuthorization(env)
  return new Headers({
    "User-Agent": "discog-search/0.1",
    ...(authorization && { Authorization: authorization }),
  })
}

function getAuthorization({
  DISCOGS_TOKEN: token,
  DISCOGS_API_KEY: key,
  DISCOGS_API_SECRET: secret,
}: DiscogsEnv) {
  if (token) return `Discogs token=${token}`
  if (key && secret) return `Discogs key=${key}, secret=${secret}`
  return undefined
}

/** The message is for logs only; clients see the fixed text in `API_ERRORS`. */
async function toFetchError(response: Response) {
  const message = [
    `Discogs API request error (${response.status})`,
    response.statusText,
    await readLimitedText(response, MAX_ERROR_BODY_BYTES),
  ]
    .filter(Boolean)
    .join(": ")

  return response.status === 429
    ? new DiscogsRateLimitError(Date.now() + getRetryDelayMs(response), message)
    : new DiscogsFetchError(message, response.status)
}

function getRetryDelayMs(response: Response) {
  const seconds = Number(response.headers.get("Retry-After"))
  return (
    1000 *
    (seconds > 0
      ? clamp(seconds, 1, RATE_LIMIT_MAX_SECONDS)
      : RATE_LIMIT_FALLBACK_SECONDS)
  )
}

/** Reads at most `maxBytes`, so a huge error body cannot exhaust memory. */
async function readLimitedText(response: Response, maxBytes: number) {
  const reader = response.body?.getReader()
  if (!reader) return ""

  const decoder = new TextDecoder()
  const readFrom = async (text: string, received: number): Promise<string> => {
    const { done, value } = await reader.read()
    if (done) return text + decoder.decode()

    const chunk = value.subarray(0, maxBytes - received)
    const next = text + decoder.decode(chunk, { stream: true })
    const total = received + chunk.byteLength
    return total < maxBytes ? readFrom(next, total) : next
  }

  try {
    return await readFrom("", 0)
  } finally {
    await reader.cancel()
  }
}
