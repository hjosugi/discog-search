import type { PlainMessageKey } from "../i18n/messages"
import type { SearchCriteria } from "./searchState"

type SampleSearch = {
  label: PlainMessageKey
  criteria: Partial<SearchCriteria>
}

/** Listed on the start page and, as URLs, in the README. */
export const SAMPLE_SEARCHES = [
  {
    label: "results.guide.sample.credit",
    criteria: { credit: "Tony Williams" },
  },
  {
    label: "results.guide.sample.role",
    criteria: { credit: "Tony Williams", role: "drums", decade: "1960" },
  },
  {
    label: "results.guide.sample.song",
    criteria: { song: "Nefertiti" },
  },
  {
    label: "results.guide.sample.creditSong",
    criteria: { credit: "Herbie Hancock", song: "Maiden Voyage" },
  },
  {
    label: "results.guide.sample.genre",
    criteria: { genre: "Jazz", country: "Japan", format: "LP", sort: "year_asc" },
  },
] as const satisfies readonly SampleSearch[]
