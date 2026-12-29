/**
 * Error thrown for any non-successful Discogs request. `status` mirrors the
 * HTTP status Discogs returned (or 502 for responses that could not be used).
 */
export class DiscogsFetchError extends Error {
  override readonly name: string = "DiscogsFetchError"
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/**
 * Thrown when Discogs answered 429, and for every request made while the
 * shared cooldown after a 429 is still active.
 */
export class DiscogsRateLimitError extends DiscogsFetchError {
  override readonly name: string = "DiscogsRateLimitError"
  readonly retryAt: number

  constructor(retryAt: number, message = "Discogs rate limit is active.") {
    super(message, 429)
    this.retryAt = retryAt
  }
}

/**
 * Thrown when a Discogs payload does not match the schema the app relies on,
 * so shape drift fails loudly at the boundary instead of deep in the UI.
 */
export class DiscogsResponseError extends DiscogsFetchError {
  override readonly name: string = "DiscogsResponseError"
  readonly endpoint: string

  constructor(endpoint: string, details: string) {
    super(`Discogs returned an unexpected response for ${endpoint}: ${details}`, 502)
    this.endpoint = endpoint
  }
}
