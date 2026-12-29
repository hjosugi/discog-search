import { mapValues, omit, pick } from "es-toolkit"

import { createTranslator, type Translate } from "../i18n/locale"
import type { SearchResult } from "../types"
import { MAX_SEARCH_PAGES, type DiscogsSearchPagination } from "./discogsSearch"
import { withQuery } from "./href"
import { isOneOf } from "./object"

export const SEARCH_SORT_OPTIONS = ["relevance", "year_desc", "year_asc"] as const
export type SearchSortOption = (typeof SEARCH_SORT_OPTIONS)[number]

/**
 * The search criteria, in URL order. The form, the URL, the search history,
 * and the API query schema all derive from this list, so a new filter is added
 * here and the compiler points at everything that has to handle it.
 */
export const SEARCH_FIELDS = [
  "credit",
  "song",
  "genre",
  "role",
  "year",
  "decade",
  "country",
  "format",
  "sort",
] as const
export type SearchField = (typeof SEARCH_FIELDS)[number]
const TEXT_FIELDS = SEARCH_FIELDS.filter((field) => field !== "sort")

export type SearchCriteria = {
  [Field in SearchField]: Field extends "sort" ? SearchSortOption : string
}
export type SearchState = SearchCriteria & { page: number }

/** Fields Discogs can search by; the others only narrow such a search. */
export const PRIMARY_FIELDS = [
  "credit",
  "song",
  "genre",
] as const satisfies readonly SearchField[]
export type PrimaryField = (typeof PRIMARY_FIELDS)[number]

/** Query parameters of older links, tried after the current name. */
export const LEGACY_FIELDS = {
  credit: ["person"],
  song: ["q", "artist"],
} as const satisfies Partial<Record<SearchField, readonly string[]>>
export type LegacyField = (typeof LEGACY_FIELDS)[keyof typeof LEGACY_FIELDS][number]

export const EMPTY_CRITERIA: SearchCriteria = {
  credit: "",
  song: "",
  genre: "",
  role: "",
  year: "",
  decade: "",
  country: "",
  format: "",
  sort: "relevance",
}

export type SearchPagination = Omit<DiscogsSearchPagination, "perPage">

export const DEFAULT_PAGINATION: SearchPagination = {
  page: 1,
  totalPages: 1,
  totalItems: 0,
  reachedPageLimit: false,
}

export const DECADE_OPTIONS = [
  "1940",
  "1950",
  "1960",
  "1970",
  "1980",
  "1990",
  "2000",
  "2010",
  "2020",
] as const

const isDecade = isOneOf(DECADE_OPTIONS)
const isSortOption = isOneOf(SEARCH_SORT_OPTIONS)

/** Trims every field; an exact year replaces a decade. */
export const normalizeCriteria = (criteria: SearchCriteria): SearchCriteria => {
  const text = mapValues(pick(criteria, TEXT_FIELDS), (value) => value.trim())
  return { ...text, decade: text.year ? "" : text.decade, sort: criteria.sort }
}

export const hasSearchCriteria = (criteria: Pick<SearchCriteria, PrimaryField>) =>
  PRIMARY_FIELDS.some((field) => criteria[field].trim() !== "")

export const toCriteria = (state: SearchState): SearchCriteria => omit(state, ["page"])

export function getSearchState(searchParams: URLSearchParams): SearchState {
  const read = (...names: readonly string[]) =>
    names.map((name) => searchParams.get(name)).find(Boolean) ?? ""

  return {
    ...normalizeCriteria({
      credit: read("credit", ...LEGACY_FIELDS.credit),
      song: read("song", ...LEGACY_FIELDS.song),
      genre: read("genre"),
      role: read("role"),
      year: toYear(read("year")),
      decade: toDecade(read("decade")),
      country: read("country"),
      format: read("format"),
      sort: toSortOption(read("sort")),
    }),
    page: getPageOption(searchParams.get("page")),
  }
}

/** Default values are left out, so equal searches always get equal URLs. */
export function buildSearchParams(
  state: SearchCriteria & Partial<Pick<SearchState, "page">>
) {
  const criteria = normalizeCriteria(state)
  const { page = 1 } = state

  return new URLSearchParams([
    ...SEARCH_FIELDS.filter(
      (field) => criteria[field] !== EMPTY_CRITERIA[field]
    ).map((field) => [field, criteria[field]]),
    ...(page > 1 ? [["page", String(page)]] : []),
  ])
}

export const buildSearchHref = (
  state: Partial<SearchCriteria> & Partial<Pick<SearchState, "page">>
) => withQuery("/search", buildSearchParams({ ...EMPTY_CRITERIA, ...state }))

export function formatSearchCriteria(
  searchState: SearchState,
  t: Translate = createTranslator("en")
) {
  const { credit, song, genre, year, decade, country, format, role } = searchState

  return [
    credit && t("criteria.credits", { value: credit }),
    song && t("criteria.tracks", { value: song }),
    genre && t("criteria.genre", { value: genre }),
    year,
    decade && t("criteria.decade", { decade }),
    country,
    format,
    role,
  ]
    .filter(Boolean)
    .join(" / ")
}

export function filterResultsByDecade(
  results: SearchResult[],
  { decade, year }: Pick<SearchState, "decade" | "year">
) {
  if (!decade || year) return results

  const start = Number(decade)
  return results.filter((result) => {
    const resultYear = Number(result.year)
    return resultYear >= start && resultYear <= start + 9
  })
}

export function getPageOption(value: string | null) {
  const page = Math.floor(Number(value ?? 1))
  return page >= 1 ? Math.min(page, MAX_SEARCH_PAGES) : 1
}

export const toSortOption = (value: string): SearchSortOption =>
  isSortOption(value) ? value : "relevance"

const toYear = (value: string) => value.trim().match(/^\d{4}$/)?.[0] ?? ""

const toDecade = (value: string) => {
  const decade = value.trim().replace(/s$/i, "")
  return isDecade(decade) ? decade : ""
}
