import type {
  DiscogsMaster,
  DiscogsRelease,
  DiscogsVideo,
  TrackItem,
} from "../types"
import { createTranslator, type Locale } from "../i18n/locale"
import type { DetailKind, ReleaseApiData } from "../server/data"
import { withQuery } from "./href"
import { buildPageMeta, compactText } from "./pageMeta"
import { normalizeText } from "./text"
import { findBestTrackMatch } from "./trackCredits"

export type DetailLocation = {
  detailId: string
  detailKind: DetailKind
  /** The search/detail query string the page was opened with. */
  backQuery: string
}

/** What the album page keeps in its URL besides the search it came from. */
type DetailParam = "track" | "role"

/**
 * Builds a link to the same album detail page with some query parameters
 * changed (`null` removes one). The search context in `backQuery` is kept so
 * "Back to List" still returns to the original results.
 */
export function buildDetailHref(
  { detailId, detailKind, backQuery }: DetailLocation,
  changes: Partial<Record<DetailParam, string | null>>
) {
  const params = new URLSearchParams(
    Object.entries({
      ...Object.fromEntries(new URLSearchParams(backQuery)),
      ...changes,
      ...(detailKind === "release" && { kind: "release" }),
    }).flatMap(([key, value]) => (value === null ? [] : [[key, value]]))
  )
  return withQuery(`/search/${detailId}`, params)
}

/**
 * Link to another release of the same master. The search context is kept,
 * the selected track is dropped because positions differ between pressings.
 */
export function buildVersionHref(releaseId: number, backQuery: string) {
  const params = new URLSearchParams(backQuery)
  params.delete("track")
  params.set("kind", "release")
  return withQuery(`/search/${releaseId}`, params)
}

/** The Discogs master that groups this album's versions, if there is one. */
export function getMasterId(
  release: DiscogsRelease,
  master: DiscogsMaster,
  detailKind: DetailKind
) {
  if (release.master_id) return release.master_id
  return detailKind === "master" ? master.id : null
}

export const buildSearchListHref = (backQuery: string) =>
  withQuery("/search", new URLSearchParams(backQuery))

export const buildCreditSearchPath = (credit: string) =>
  withQuery("/search", new URLSearchParams({ credit }))

export function getCoverImage(release: DiscogsRelease, master: DiscogsMaster) {
  return release.images?.[0]?.uri || master.images?.[0]?.uri || null
}

export function getThumbnailImage(
  release: DiscogsRelease,
  master: DiscogsMaster
) {
  const image = release.images?.[0] || master.images?.[0]
  return image?.uri150 || image?.uri || null
}

export function getArtistName(release: DiscogsRelease, master: DiscogsMaster) {
  return (
    release.artists_sort ||
    release.artists?.map((artist) => artist.name).join(", ") ||
    master.artists?.map((artist) => artist.name).join(", ") ||
    ""
  )
}

/** Up to three videos, preferring the ones whose title mentions the track. */
export function getMatchingVideos(videos: DiscogsVideo[], trackTitle?: string) {
  if (!trackTitle) return videos.slice(0, 3)

  const normalizedTrackTitle = normalizeText(trackTitle)
  const matchedVideos = videos.filter((video) =>
    normalizeText(video.title).includes(normalizedTrackTitle)
  )
  return (matchedVideos.length > 0 ? matchedVideos : videos).slice(0, 3)
}

/** The URL-selected track, else the best match for the searched song, else the first track. */
export function pickSelectedTrack(
  tracks: TrackItem[],
  selectedTrackPosition: string | null,
  searchQuery: string
) {
  return (
    tracks.find((track) => track.position === selectedTrackPosition) ||
    findBestTrackMatch(tracks, searchQuery) ||
    tracks[0]
  )
}

export function buildAlbumPageMeta(
  data:
    | Pick<
        ReleaseApiData,
        "master" | "release" | "searchQuery" | "selectedTrackPosition"
      >
    | undefined,
  locale: Locale = "en"
) {
  const t = createTranslator(locale)

  if (!data) {
    return buildPageMeta({
      title: t("album.meta.defaultTitle"),
      description: t("album.meta.defaultDescription"),
    })
  }

  const { master, release, searchQuery, selectedTrackPosition } = data
  const artistName = getArtistName(release, master)
  const title = t("album.meta.title", {
    title: release.title,
    artist: artistName ? t("album.meta.by", { artist: artistName }) : "",
  })
  const selectedTrack = pickSelectedTrack(
    release.tracklist || master.tracklist || [],
    selectedTrackPosition,
    searchQuery
  )
  const album = `${artistName ? `${artistName} - ` : ""}${release.title}${release.year ? ` (${release.year})` : ""}`
  const description = t("album.meta.description", {
    album,
    track: selectedTrack
      ? t("album.meta.trackFocus", { title: selectedTrack.title })
      : "",
  })

  return buildPageMeta({
    title: compactText(title, 90),
    description: compactText(description),
    image: getCoverImage(release, master) || "/logo-dark.png",
    type: "music.album",
  })
}
