import type { AppPath } from "./types"

/** Appends a query string, leaving the path alone when there are no params. */
export const withQuery = <const Path extends AppPath>(
  path: Path,
  params: URLSearchParams
): Path | `${Path}?${string}` =>
  params.size > 0 ? `${path}?${params.toString()}` : path
