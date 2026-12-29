import type {
  DiscogsMaster,
  DiscogsRelease,
  MasterVersion,
  SearchResult,
} from "../types"
import type { ApiErrorCode } from "../utils/apiErrors"
import { searchDiscogsAlbums } from "../utils/discogsSearch"
import {
  DEFAULT_PAGINATION,
  filterResultsByDecade,
  getSearchState,
  hasSearchCriteria,
  type SearchPagination,
} from "../utils/searchState"
import { rankSearchResults } from "../utils/searchRanking"
import { findBestTrackMatch } from "../utils/trackCredits"
import type { DiscogsApi } from "./discogs"

export type DetailKind = "master" | "release"

export type SearchApiData = {
  results: SearchResult[]
  pagination: SearchPagination
  /** Set when only some of the requested pages could be loaded. */
  errorCode?: ApiErrorCode
}

export type SuggestionApiData = {
  suggestions: SearchResult[]
}

export type ReleaseApiData = {
  master: DiscogsMaster
  release: DiscogsRelease
  selectedTrackPosition: string | null
  searchQuery: string
  roleFilter: string
  backQuery: string
  detailId: string
  detailKind: DetailKind
}

export type MasterVersionsApiData = {
  masterId: string
  versions: MasterVersion[]
  pagination: Omit<SearchPagination, "reachedPageLimit">
}

export const MASTER_VERSIONS_PER_PAGE = 100
const MAX_SUGGESTIONS = 5
const MIN_SUGGESTION_QUERY_LENGTH = 3

/**
 * The functions below reject with `DiscogsFetchError` subclasses. They never
 * catch them: `onError` in `./app` turns every failure into an API error.
 */
export async function getSearchApiData(
  searchParams: URLSearchParams,
  discogs: DiscogsApi
): Promise<SearchApiData> {
  const state = getSearchState(searchParams)
  if (!hasSearchCriteria(state)) {
    return { results: [], pagination: DEFAULT_PAGINATION }
  }

  const { results, pagination, rateLimited } = await searchDiscogsAlbums(
    state,
    discogs.search
  )

  return {
    results: rankSearchResults(filterResultsByDecade(results, state), state),
    pagination: {
      page: pagination.page,
      totalPages: pagination.totalPages,
      totalItems: pagination.totalItems,
      reachedPageLimit: pagination.reachedPageLimit,
    },
    ...(rateLimited && { errorCode: "discogs_rate_limited" }),
  }
}

export async function getSuggestionsApiData(
  searchParams: URLSearchParams,
  discogs: DiscogsApi
): Promise<SuggestionApiData> {
  const { song, credit, genre } = getSearchState(searchParams)
  if (song.length < MIN_SUGGESTION_QUERY_LENGTH) return { suggestions: [] }

  const { results = [] } = await discogs.search({
    track: song,
    credit: credit || null,
    genre: genre || null,
    type: "release",
    per_page: MAX_SUGGESTIONS,
    page: 1,
  })
  return { suggestions: results.slice(0, MAX_SUGGESTIONS) }
}

export async function getReleaseApiData(
  id: number,
  searchParams: URLSearchParams,
  discogs: DiscogsApi
): Promise<ReleaseApiData> {
  const detailKind = searchParams.get("kind") === "release" ? "release" : "master"
  const searchQuery = searchParams.get("song") || searchParams.get("q") || ""
  const { master, release } = await ALBUM_LOADERS[detailKind](id, discogs)
  const tracks = release.tracklist ?? master.tracklist ?? []

  return {
    master,
    release,
    selectedTrackPosition:
      searchParams.get("track") ||
      findBestTrackMatch(tracks, searchQuery)?.position ||
      null,
    searchQuery,
    roleFilter: searchParams.get("role") ?? "",
    backQuery: searchParams.toString(),
    detailId: String(id),
    detailKind,
  }
}

type AlbumLoader = (
  id: number,
  discogs: DiscogsApi
) => Promise<{ master: DiscogsMaster; release: DiscogsRelease }>

/** Either id leads to the pair; a missing half is stood in for by the other. */
const ALBUM_LOADERS: Record<DetailKind, AlbumLoader> = {
  release: async (id, discogs) => {
    const release = await discogs.getRelease(id)
    const master = release.master_id
      ? await discogs.getMaster(release.master_id)
      : release
    return { master, release }
  },
  master: async (id, discogs) => {
    const master = await discogs.getMaster(id)
    const release = master.main_release
      ? await discogs.getRelease(master.main_release)
      : master
    return { master, release }
  },
}

export async function getMasterVersionsApiData(
  id: number,
  page: number,
  discogs: DiscogsApi
): Promise<MasterVersionsApiData> {
  const { versions = [], pagination } = await discogs.getMasterVersions(id, {
    page,
    perPage: MASTER_VERSIONS_PER_PAGE,
  })

  return {
    masterId: String(id),
    versions,
    pagination: {
      page: pagination?.page ?? page,
      totalPages: pagination?.pages ?? page,
      totalItems: pagination?.items ?? versions.length,
    },
  }
}
