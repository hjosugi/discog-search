import { isOneOf, isRecord } from "./object"

/**
 * Every error the API can answer with. The status, the English message, the
 * `ApiErrorCode` union, and the `error.<code>` translation keys all come from
 * this table. Messages are fixed text, so upstream details never reach
 * clients.
 */
export const API_ERRORS = {
  bad_request: { status: 422, error: "Invalid request parameters." },
  not_found: { status: 404, error: "This API endpoint does not exist." },
  too_many_requests: {
    status: 429,
    error: "Too many requests. Please wait a minute and try again.",
  },
  discogs_auth: {
    status: 502,
    error: "Discogs rejected the server's credentials.",
  },
  discogs_rate_limited: {
    status: 429,
    error: "Discogs rate limit was reached. Please wait a moment and try again.",
  },
  discogs_not_found: {
    status: 404,
    error: "This Discogs item could not be found.",
  },
  discogs_bad_response: {
    status: 502,
    error: "Discogs returned data in an unexpected format.",
  },
  discogs_error: {
    status: 502,
    error: "Discogs could not complete the request. Please try again.",
  },
  internal: { status: 500, error: "Internal server error." },
} as const satisfies Record<string, { status: number; error: string }>

export type ApiErrorCode = keyof typeof API_ERRORS
export type ApiErrorStatus = (typeof API_ERRORS)[ApiErrorCode]["status"]
export type ApiErrorBody = { error: string; code: ApiErrorCode }

export const API_ERROR_CODES = Object.keys(API_ERRORS) as [
  ApiErrorCode,
  ...ApiErrorCode[],
]

export const isApiErrorCode = isOneOf(API_ERROR_CODES)

export const toApiErrorBody = (code: ApiErrorCode): ApiErrorBody => ({
  error: API_ERRORS[code].error,
  code,
})

/** Reads the stable code out of an unknown error body, if it has one. */
export const getApiErrorCode = (body: unknown): ApiErrorCode | undefined =>
  isRecord(body) && isApiErrorCode(body.code) ? body.code : undefined
