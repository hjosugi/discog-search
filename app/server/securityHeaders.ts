/**
 * Security headers for both halves of the site: API responses get theirs from
 * the Worker, static files and pages from the `_headers` file that
 * `scripts/write-headers.ts` generates after a build.
 */

type FetchDirective =
  | "default-src"
  | "script-src"
  | "style-src"
  | "img-src"
  | "connect-src"
  | "font-src"
  | "frame-src"
  | "manifest-src"
  | "object-src"
type Directive = FetchDirective | "base-uri" | "form-action" | "frame-ancestors"

export type ScriptHash = `'sha256-${string}'`

/** Quoting mistakes such as `self` or `none` without quotes do not compile. */
type Source =
  | "'self'"
  | "'none'"
  | "'unsafe-inline'"
  | "data:"
  | ScriptHash
  | `https://${string}.${string}`

type Policy = Partial<Record<Directive, readonly [Source, ...Source[]]>>

export const serializePolicy = (policy: Policy) =>
  Object.entries(policy)
    .map(([directive, sources]) => [directive, ...sources].join(" "))
    .join("; ")

export const buildPagePolicy = (scriptHashes: readonly ScriptHash[]) =>
  serializePolicy({
    "default-src": ["'none'"],
    "script-src": ["'self'", ...scriptHashes],
    // Emotion (Chakra UI) inserts <style> elements at runtime.
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "https://*.discogs.com", "https://i.ytimg.com"],
    "connect-src": ["'self'"],
    "font-src": ["'self'"],
    "frame-src": ["https://www.youtube-nocookie.com"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'none'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  })

const COMMON_HEADERS = {
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
} as const

export const PAGE_HEADERS = {
  ...COMMON_HEADERS,
  "Cross-Origin-Opener-Policy": "same-origin",
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
} as const

export const API_HEADERS = {
  ...COMMON_HEADERS,
  "Content-Security-Policy": serializePolicy({
    "default-src": ["'none'"],
    "frame-ancestors": ["'none'"],
  }),
  "Cross-Origin-Resource-Policy": "same-origin",
} as const
