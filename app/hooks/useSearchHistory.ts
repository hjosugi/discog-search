import { useCallback, useEffect, useState } from "react"

import { compact } from "es-toolkit"

import { createTranslator, type Translate } from "../i18n/locale"
import { isRecord } from "../utils/object"
import {
  buildSearchHref,
  getSearchState,
  hasSearchCriteria,
  normalizeCriteria,
  SEARCH_FIELDS,
  toCriteria,
  type SearchCriteria,
} from "../utils/searchState"

export type SearchHistoryEntry = SearchCriteria & {
  /** The search's URL, which is equal for equal searches. */
  id: string
  createdAt: number
}

const STORAGE_KEY = "discog-search:recent-searches"
const MAX_HISTORY_ITEMS = 10

export function useSearchHistory(activeSearch: SearchCriteria) {
  const [entries, setEntries] = useState<SearchHistoryEntry[]>([])
  const [isHydrated, setIsHydrated] = useState(false)

  useEffect(() => {
    setEntries(readSearchHistory())
    setIsHydrated(true)
  }, [])

  useEffect(() => {
    if (!isHydrated || !hasSearchCriteria(activeSearch)) return

    setEntries((currentEntries) => {
      const nextEntries = addSearchHistoryEntry(currentEntries, activeSearch)
      writeSearchHistory(nextEntries)
      return nextEntries
    })
  }, [activeSearch, isHydrated])

  const removeEntry = useCallback((id: string) => {
    setEntries((currentEntries) => {
      const nextEntries = currentEntries.filter((entry) => entry.id !== id)
      writeSearchHistory(nextEntries)
      return nextEntries
    })
  }, [])

  const clearEntries = useCallback(() => {
    writeSearchHistory([])
    setEntries([])
  }, [])

  return {
    entries: isHydrated ? entries : [],
    removeEntry,
    clearEntries,
  }
}

export function addSearchHistoryEntry(
  entries: SearchHistoryEntry[],
  input: SearchCriteria,
  createdAt = Date.now()
): SearchHistoryEntry[] {
  if (!hasSearchCriteria(input)) return entries

  const added = toEntry(input, createdAt)
  return [added, ...entries.filter((entry) => entry.id !== added.id)].slice(
    0,
    MAX_HISTORY_ITEMS
  )
}

export function buildSearchHistorySummary(
  { credit, song, genre, role, year, decade, country, format }: SearchCriteria,
  t: Translate = createTranslator("en")
) {
  return (
    [
      credit && t("history.credit", { value: credit }),
      song && t("history.song", { value: song }),
      genre && t("history.genre", { value: genre }),
      role && t("history.role", { value: role }),
      year || (decade && t("history.decade", { decade })),
      country,
      format,
    ]
      .filter(Boolean)
      .join(" / ") || t("history.fallback")
  )
}

function readSearchHistory(): SearchHistoryEntry[] {
  if (typeof window === "undefined") return []

  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    if (!value) return []
    return parseSearchHistory(JSON.parse(value))
  } catch {
    return []
  }
}

function writeSearchHistory(entries: SearchHistoryEntry[]) {
  if (typeof window === "undefined") return

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
  } catch {
    // Ignore storage failures so private browsing and quota errors do not block search.
  }
}

/** Parses untrusted stored JSON, dropping malformed entries. */
export const parseSearchHistory = (value: unknown): SearchHistoryEntry[] =>
  Array.isArray(value)
    ? compact(value.map(parseSearchHistoryEntry)).slice(0, MAX_HISTORY_ITEMS)
    : []

function parseSearchHistoryEntry(value: unknown) {
  if (!isRecord(value)) return null

  // Stored entries use the URL's field names, so the URL parser validates them.
  const criteria = toCriteria(
    getSearchState(
      new URLSearchParams(
        SEARCH_FIELDS.map((field) => [field, toText(value[field])])
      )
    )
  )
  if (!hasSearchCriteria(criteria)) return null

  return toEntry(
    criteria,
    Number.isFinite(value.createdAt) ? Number(value.createdAt) : Date.now()
  )
}

const toEntry = (criteria: SearchCriteria, createdAt: number): SearchHistoryEntry => ({
  ...normalizeCriteria(criteria),
  id: buildSearchHref(criteria),
  createdAt,
})

const toText = (value: unknown) => (typeof value === "string" ? value : "")
