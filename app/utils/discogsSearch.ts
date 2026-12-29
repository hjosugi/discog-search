import type { SearchParam, SearchResult } from "../types"
import type { DiscogsApi } from "../server/discogs"
import { DiscogsRateLimitError } from "../server/discogs/errors"

export const SEARCH_RESULTS_PER_PAGE = 100
export const MAX_SEARCH_PAGES = 10

export type DiscogsSearchFilters = {
  credit: string
  song: string
  genre: string
  year?: string
  country?: string
  format?: string
  page?: number
}

export type DiscogsSearchPagination = {
  page: number
  totalPages: number
  totalItems: number
  perPage: number
  reachedPageLimit: boolean
}

export type DiscogsAlbumSearchResult = {
  results: SearchResult[]
  pagination: DiscogsSearchPagination
  /**
   * True when a later page hit the Discogs rate limit and the results only
   * contain the pages fetched before it. A rate limit on the first page is
   * thrown as `DiscogsRateLimitError` instead.
   */
  rateLimited: boolean
}

type DiscogsSearch = DiscogsApi["search"]
type DiscogsSearchPage = Awaited<ReturnType<DiscogsSearch>>
type SearchMode = "track" | "text"

/**
 * Searches by track title first. Discogs track metadata is uneven, so a song
 * without any match is searched again as free text.
 */
export async function searchDiscogsAlbums(
  { page = 1, ...filters }: DiscogsSearchFilters,
  search: DiscogsSearch
): Promise<DiscogsAlbumSearchResult> {
  const lastPage = clampPage(page)
  const searchBy = (mode: SearchMode) =>
    collectPages(buildSearchParams(filters, mode), lastPage, search)

  const primary = await searchBy("track")
  const needsFallback =
    filters.song !== "" && primary.results.length === 0 && !primary.rateLimited

  return needsFallback ? searchBy("text") : primary
}

const buildSearchParams = (
  {
    credit,
    song,
    genre,
    year = "",
    country = "",
    format = "",
  }: Omit<DiscogsSearchFilters, "page">,
  mode: SearchMode
): SearchParam => ({
  q: mode === "text" ? song || null : null,
  credit: credit || null,
  track: mode === "track" ? song || null : null,
  genre: genre || null,
  year: year || null,
  country: country || null,
  format: format || null,
  type: credit || song ? "release" : "master",
  per_page: SEARCH_RESULTS_PER_PAGE,
  page: 1,
})

/** Loads pages 1 to `lastPage` in order, stopping early when Discogs runs out. */
async function collectPages(
  params: SearchParam,
  lastPage: number,
  search: DiscogsSearch,
  loaded?: DiscogsAlbumSearchResult
): Promise<DiscogsAlbumSearchResult> {
  const pageNumber = loaded ? loaded.pagination.page + 1 : 1
  const response = await search({ ...params, page: pageNumber }).catch(
    (error: unknown) => {
      // Keep the pages that already loaded when a later page is rate limited.
      if (loaded && error instanceof DiscogsRateLimitError) return null
      throw error
    }
  )
  if (loaded && !response) return { ...loaded, rateLimited: true }

  const results = [...(loaded?.results ?? []), ...(response?.results ?? [])]
  const pagination = toPagination(
    response?.pagination,
    pageNumber,
    params.per_page,
    results.length
  )
  const next = { results, pagination, rateLimited: false }

  return pagination.page < Math.min(pagination.totalPages, lastPage)
    ? collectPages(params, lastPage, search, next)
    : next
}

const clampPage = (page: number) =>
  Number.isFinite(page) ? Math.min(Math.max(Math.floor(page), 1), MAX_SEARCH_PAGES) : 1

function toPagination(
  pagination: DiscogsSearchPage["pagination"],
  requestedPage: number,
  requestedPerPage: number,
  loadedItems: number
): DiscogsSearchPagination {
  // Trust the requested number over the reported one: a repeated page number
  // in a response must not make `collectPages` ask for the same page forever.
  const page = requestedPage
  // Discogs reports 0 pages for an empty result.
  const totalPages = pagination?.pages || page

  return {
    page,
    totalPages,
    totalItems: pagination?.items ?? loadedItems,
    perPage: pagination?.per_page ?? requestedPerPage,
    reachedPageLimit: page >= MAX_SEARCH_PAGES && page < totalPages,
  }
}
