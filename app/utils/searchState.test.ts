import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import { SAMPLE_SEARCHES } from "./sampleSearches"
import {
  buildSearchHref,
  buildSearchParams,
  EMPTY_CRITERIA,
  getSearchState,
  hasSearchCriteria,
} from "./searchState"

const read = (query: string) => getSearchState(new URLSearchParams(query))

describe("getSearchState", () => {
  it("round-trips through the URL", () => {
    const query =
      "credit=Tony+Williams&song=Nefertiti&genre=Jazz&role=drums&decade=1960&country=US&format=LP&sort=year_asc&page=2"
    expect(buildSearchParams(read(query)).toString()).toBe(query)
  })

  it("reads the parameter names of older links", () => {
    expect(read("person=Tony&artist=Miles")).toMatchObject({
      credit: "Tony",
      song: "Miles",
    })
    expect(read("person=Old&credit=New")).toMatchObject({ credit: "New" })
  })

  it("falls back to defaults for invalid values", () => {
    expect(read("year=19x&decade=1234&sort=random&page=-1")).toEqual({
      ...EMPTY_CRITERIA,
      page: 1,
    })
    expect(read("page=999").page).toBe(10)
    expect(read("page=abc").page).toBe(1)
  })

  it("prefers an exact year over a decade", () => {
    expect(read("year=1968&decade=1970s")).toMatchObject({ year: "1968", decade: "" })
    expect(read("decade=1970s").decade).toBe("1970")
  })
})

describe("SAMPLE_SEARCHES", () => {
  const hrefs = SAMPLE_SEARCHES.map(({ criteria }) => buildSearchHref(criteria))

  it("only contains searches that run and keep all of their criteria", () => {
    for (const [index, href] of hrefs.entries()) {
      const state = read(href.split("?")[1] ?? "")
      expect(hasSearchCriteria(state), href).toBe(true)
      expect(state, href).toMatchObject(SAMPLE_SEARCHES[index]?.criteria ?? {})
    }
  })

  it("matches the sample URLs in the README", () => {
    const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8")
    for (const href of hrefs) expect(readme).toContain(href)
  })
})
