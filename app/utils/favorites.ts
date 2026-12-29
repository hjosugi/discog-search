import { compact, uniqBy } from "es-toolkit"

import type { DetailKind } from "../server/data"
import { withQuery } from "./href"
import { defined, isOneOf, isRecord } from "./object"

export type FavoriteAlbum = {
  /** Discogs master or release id used by the detail route. */
  id: string
  kind: DetailKind
  title: string
  artist?: string
  year?: string
  thumb?: string
  /** Search context the album was saved from, shown as a memo. */
  credit?: string
  song?: string
  savedAt: number
}

export type FavoriteAlbumInput = Omit<FavoriteAlbum, "savedAt">
export type FavoriteId = Pick<FavoriteAlbum, "id" | "kind">

export const FAVORITES_STORAGE_KEY = "discog-search:favorites"
export const MAX_FAVORITES = 200

const isDetailKind = isOneOf(["master", "release"] satisfies DetailKind[])

export function getFavoriteKey(album: FavoriteId) {
  return `${album.kind}:${album.id}`
}

export function isFavoriteAlbum(
  entries: FavoriteAlbum[],
  album: FavoriteId
) {
  const key = getFavoriteKey(album)
  return entries.some((entry) => getFavoriteKey(entry) === key)
}

/** Adds the album to the front of the list, replacing an older copy of it. */
export function addFavorite(
  entries: FavoriteAlbum[],
  album: FavoriteAlbumInput,
  savedAt = Date.now()
) {
  const normalized = normalizeFavorite({ ...album, savedAt })
  if (!normalized) return entries

  const key = getFavoriteKey(normalized)
  return [
    normalized,
    ...entries.filter((entry) => getFavoriteKey(entry) !== key),
  ].slice(0, MAX_FAVORITES)
}

export function removeFavorite(
  entries: FavoriteAlbum[],
  album: FavoriteId
) {
  const key = getFavoriteKey(album)
  return entries.filter((entry) => getFavoriteKey(entry) !== key)
}

export function toggleFavorite(
  entries: FavoriteAlbum[],
  album: FavoriteAlbumInput,
  savedAt = Date.now()
) {
  return isFavoriteAlbum(entries, album)
    ? removeFavorite(entries, album)
    : addFavorite(entries, album, savedAt)
}

/** Link back to the saved album, restoring the credit/song it was saved with. */
export const buildFavoriteHref = ({ id, kind, credit, song }: FavoriteAlbum) =>
  withQuery(
    `/search/${id}`,
    new URLSearchParams({
      ...(credit && { credit }),
      ...(song && { song }),
      ...(kind === "release" && { kind }),
    })
  )

/** Parses untrusted stored JSON, dropping malformed entries and duplicates. */
export const parseFavorites = (value: unknown): FavoriteAlbum[] =>
  Array.isArray(value)
    ? uniqBy(compact(value.map(normalizeFavorite)), getFavoriteKey).slice(
        0,
        MAX_FAVORITES
      )
    : []

function normalizeFavorite(value: unknown): FavoriteAlbum | null {
  if (!isRecord(value)) return null

  const id = toText(value.id)
  const title = toText(value.title)
  const { kind, savedAt } = value
  if (!/^\d+$/.test(id) || !title || !isDetailKind(kind)) return null

  return defined({
    id,
    kind,
    title,
    artist: toText(value.artist) || undefined,
    year: toText(value.year) || undefined,
    thumb: toText(value.thumb) || undefined,
    credit: toText(value.credit) || undefined,
    song: toText(value.song) || undefined,
    savedAt: Number.isFinite(savedAt) ? Number(savedAt) : Date.now(),
  })
}

function toText(value: unknown) {
  if (Number.isFinite(value)) return String(value)
  return typeof value === "string" ? value.trim() : ""
}
