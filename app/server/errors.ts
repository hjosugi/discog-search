import type { ApiErrorCode } from "../utils/apiErrors"
import {
  DiscogsFetchError,
  DiscogsRateLimitError,
  DiscogsResponseError,
} from "./discogs/errors"

/** Classifies anything thrown while serving a request. */
export function toApiErrorCode(error: unknown): ApiErrorCode {
  if (error instanceof DiscogsRateLimitError) return "discogs_rate_limited"
  if (error instanceof DiscogsResponseError) return "discogs_bad_response"
  if (!(error instanceof DiscogsFetchError)) return "internal"

  switch (error.status) {
    case 401:
    case 403:
      return "discogs_auth"
    case 404:
      return "discogs_not_found"
    default:
      return "discogs_error"
  }
}

/** Conditions that are part of normal operation and not worth a log line. */
const EXPECTED_CODES: ReadonlySet<ApiErrorCode> = new Set([
  "discogs_rate_limited",
  "discogs_not_found",
])

export const isUnexpectedError = (code: ApiErrorCode) => !EXPECTED_CODES.has(code)
