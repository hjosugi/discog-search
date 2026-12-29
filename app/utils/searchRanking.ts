import { orderBy, sumBy, uniqBy } from "es-toolkit"
import { filter, flow } from "es-toolkit/fp"

import type { SearchResult } from "../types"
import type { PrimaryField, SearchCriteria, SearchSortOption } from "./searchState"
import { normalizeForRanking } from "./text"

type RankingQuery = {
  song: string
  songTokens: string[]
  creditTokens: string[]
  genreTokens: string[]
}

type Candidate = {
  result: SearchResult
  title: string
  /** Everything searchable about the release, title included. */
  text: string
  genres: string
  leaderTokens: ReadonlySet<string>
}

type ScoredResult = { result: SearchResult; score: number }
type ScoreRule = (candidate: Candidate, query: RankingQuery) => number

const MIN_SCORE = -30

const when = (condition: unknown, points: number) => (condition ? points : 0)

/** `hit` points for every matched token, minus `miss` for every other one. */
const scoreTokens = (tokens: string[], text: string, hit: number, miss: number) =>
  sumBy(tokens, (token) => (text.includes(token) ? hit : -miss))

const SCORE_RULES: readonly ScoreRule[] = [
  // Song title
  ({ title }, { song }) =>
    song === ""
      ? 0
      : when(title === song, 80) +
        when(title.includes(song), 40) +
        when(title.startsWith(song), 20),
  ({ text }, { songTokens }) => scoreTokens(songTokens, text, 12, 18),
  // Credit
  ({ text }, { creditTokens }) => scoreTokens(creditTokens, text, 4, 0),
  // Sideman searches look for other people's albums, so a person's own
  // albums rank lower.
  ({ leaderTokens }, { creditTokens }) =>
    when(
      creditTokens.length > 0 && creditTokens.every((token) => leaderTokens.has(token)),
      -24
    ),
  // Genre
  ({ genres }, { genreTokens }) => scoreTokens(genreTokens, genres, 18, 10),
  // Release metadata
  ({ result }) =>
    when(result.type === "master", 8) +
    when(result.thumb, 4) +
    when(result.year, 3) +
    when(result.format?.some((format) => /album|lp|cd/i.test(format)), 3) +
    when(/various artists/i.test(result.title), -12),
]

const score = ({ score: value }: ScoredResult) => value
const year = ({ result }: ScoredResult) => toYear(result) ?? 0
/** Undated releases go last when the oldest come first. */
const yearOrLast = ({ result }: ScoredResult) => toYear(result) ?? Infinity

const SORT_ORDERS = {
  relevance: { by: [score, year], orders: ["desc", "desc"] },
  year_desc: { by: [year, score], orders: ["desc", "desc"] },
  year_asc: { by: [yearOrLast, score], orders: ["asc", "desc"] },
} as const satisfies Record<
  SearchSortOption,
  {
    by: readonly ((item: ScoredResult) => number)[]
    orders: readonly ("asc" | "desc")[]
  }
>

export function rankSearchResults(
  results: SearchResult[],
  filters: Pick<SearchCriteria, PrimaryField> & Partial<Pick<SearchCriteria, "sort">>
): SearchResult[] {
  const { by, orders } = SORT_ORDERS[filters.sort ?? "relevance"]
  const query = toQuery(filters)

  return flow(
    (items: SearchResult[]) => uniqBy(items, getDuplicateKey),
    (items) => items.map((result) => scoreResult(result, query)),
    filter((item) => item.score > MIN_SCORE),
    (items) => orderBy(items, [...by], [...orders]),
    (items) => items.map(({ result }) => result)
  )(results)
}

function scoreResult(result: SearchResult, query: RankingQuery): ScoredResult {
  const candidate = toCandidate(result)
  return { result, score: sumBy(SCORE_RULES, (rule) => rule(candidate, query)) }
}

const toQuery = ({
  song,
  credit,
  genre,
}: Pick<SearchCriteria, PrimaryField>): RankingQuery => ({
  song: normalizeForRanking(song),
  songTokens: tokenize(song),
  creditTokens: tokenize(credit),
  genreTokens: tokenize(genre),
})

const toCandidate = (result: SearchResult): Candidate => {
  const { title, artist, country, format, label, genre, style, catno } = result
  return {
    result,
    title: normalizeForRanking(title),
    text: joinText([title, artist, country, format, label, genre, style, catno]),
    genres: joinText([genre, style]),
    // Discogs titles read "Artist - Album".
    leaderTokens: new Set(tokenize(title.split(/\s+[-–—]\s+/)[0] ?? "")),
  }
}

const joinText = (values: ReadonlyArray<string | string[] | undefined>) =>
  normalizeForRanking(values.flat().filter(Boolean).join(" "))

const getDuplicateKey = ({ title, year, country }: SearchResult) =>
  [normalizeForRanking(title), year ?? "", country ?? ""].join("|")

const tokenize = (value: string) =>
  normalizeForRanking(value)
    .split(" ")
    .filter((token) => token.length > 1)

function toYear({ year }: SearchResult) {
  const value = Number(year)
  return value > 0 ? value : undefined
}
