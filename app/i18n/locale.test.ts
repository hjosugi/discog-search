import { describe, expect, it } from "vitest"

import {
  buildLocaleCookie,
  getLocaleFromCookie,
  negotiateLocale,
  translateApiError,
  createTranslator,
} from "./locale"
import { en, ja } from "./messages"

const placeholders = (value: string) =>
  [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()

describe("messages", () => {
  it("defines every English key in Japanese with a non-empty value", () => {
    expect(Object.keys(ja).sort()).toEqual(Object.keys(en).sort())
    for (const [key, value] of Object.entries(ja)) {
      expect(value.trim(), key).not.toBe("")
    }
  })

  it("uses the same placeholders in both languages", () => {
    for (const key of Object.keys(en) as Array<keyof typeof en>) {
      expect(placeholders(ja[key]), key).toEqual(placeholders(en[key]))
    }
  })
})

describe("translate", () => {
  it("fills placeholders", () => {
    const params = { count: 2, total: 5 }
    expect(createTranslator("en")("search.summary.partial", params)).toBe("2 of 5 albums")
    expect(createTranslator("ja")("search.summary.partial", params)).toBe(
      "5 件中 2 件のアルバム"
    )
  })

  it("takes exactly the parameters a message has", () => {
    const t = createTranslator("en")

    // @ts-expect-error `total` is missing; it stays visible at runtime.
    expect(t("results.showing", { count: 1 })).toBe("Showing 1 of {total} albums")
    // @ts-expect-error This message has no parameters.
    expect(t("nav.main", { count: 1 })).toBe("Main")
    // @ts-expect-error A message with parameters needs them.
    expect(t("search.decade.label")).toBe("{decade}s")
  })

  it("localizes API error codes and falls back to the server message", () => {
    const t = createTranslator("ja")
    expect(translateApiError(t, "discogs_rate_limited", "fallback")).toBe(
      ja["error.discogs_rate_limited"]
    )
    expect(translateApiError(t, "unknown_code", "fallback")).toBe("fallback")
    expect(translateApiError(t, undefined, "fallback")).toBe("fallback")
  })
})

describe("locale negotiation", () => {
  it("picks the first supported browser language", () => {
    expect(negotiateLocale(["ja-JP", "en-US"])).toBe("ja")
    expect(negotiateLocale(["fr-FR", "en-GB", "ja"])).toBe("en")
    expect(negotiateLocale(["de-DE"])).toBe("en")
    expect(negotiateLocale([])).toBe("en")
  })

  it("reads and writes the lang cookie", () => {
    expect(getLocaleFromCookie("a=1; lang=ja")).toBe("ja")
    expect(getLocaleFromCookie("lang=xx")).toBeNull()
    expect(getLocaleFromCookie("")).toBeNull()
    expect(getLocaleFromCookie("lang=%")).toBeNull()
    expect(buildLocaleCookie("ja")).toBe(
      "lang=ja; Path=/; Max-Age=31536000; SameSite=Lax"
    )
  })
})
