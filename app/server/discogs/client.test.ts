import { afterEach, describe, expect, it, vi } from "vitest"

import { createDiscogsApi } from "./api"
import { createMemoryCacheStore } from "./cache"
import { createDiscogsClient, type DiscogsPath } from "./client"
import {
  DiscogsFetchError,
  DiscogsRateLimitError,
  DiscogsResponseError,
} from "./errors"

const env = {
  DISCOGS_API_BASE_URL: "https://discogs.test",
  DISCOGS_TOKEN: "test-token",
}

describe("Discogs client", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("serves repeated requests from the response cache", async () => {
    const fetchMock = stubFetch(() => Response.json({ id: 1, title: "Cached" }))
    const client = freshClient()

    await client.request(rawRequest("masters/1"))
    await client.request(rawRequest("masters/1"))

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("throws DiscogsRateLimitError on 429 and during the cooldown", async () => {
    const fetchMock = stubFetch(
      () =>
        new Response("slow down", {
          status: 429,
          headers: { "Retry-After": "60" },
        })
    )
    const client = freshClient()

    const first = (await client
      .request(rawRequest("masters/1"))
      .catch((error: unknown) => error)) as DiscogsRateLimitError
    expect(first).toBeInstanceOf(DiscogsRateLimitError)
    expect(first.status).toBe(429)
    expect(first.retryAt).toBeGreaterThan(Date.now() + 50_000)

    await expect(client.request(rawRequest("masters/2"))).rejects.toBeInstanceOf(
      DiscogsRateLimitError
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("caps the cooldown a Retry-After header can ask for", async () => {
    stubFetch(
      () => new Response("", { status: 429, headers: { "Retry-After": "86400" } })
    )

    const error = await freshClient()
      .request(rawRequest("masters/1"))
      .catch((value: unknown) => value)

    expect(error).toBeInstanceOf(DiscogsRateLimitError)
    expect((error as DiscogsRateLimitError).retryAt).toBeLessThanOrEqual(
      Date.now() + 300_000
    )
  })

  it("reports network failures and truncates huge error bodies", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockRejectedValueOnce(new TypeError("network down"))
        .mockResolvedValueOnce(new Response("x".repeat(100_000), { status: 500 }))
    )
    const client = freshClient()
    const fail = () =>
      client.request(rawRequest("masters/1")).catch((value: unknown) => value)

    expect(await fail()).toMatchObject({ name: "DiscogsFetchError", status: 502 })
    const error = (await fail()) as DiscogsFetchError
    expect(error.status).toBe(500)
    expect(error.message.length).toBeLessThan(2200)
  })

  it("throws DiscogsFetchError for other HTTP failures", async () => {
    stubFetch(() => Response.json({ message: "nope" }, { status: 404 }))
    const client = freshClient()

    const error = (await client
      .request(rawRequest("masters/404"))
      .catch((value: unknown) => value)) as DiscogsFetchError

    expect(error).toBeInstanceOf(DiscogsFetchError)
    expect(error).not.toBeInstanceOf(DiscogsRateLimitError)
    expect(error.status).toBe(404)
  })
})

describe("Discogs API schemas", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("returns validated payloads and treats null fields as missing", async () => {
    stubFetch(() =>
      Response.json({
        id: 7,
        title: "Speak No Evil",
        year: null,
        tracklist: [
          { position: "A1", type_: "track", title: "Witch Hunt", duration: null },
        ],
        extraartists: [{ name: "Elvin Jones", role: "Drums", tracks: null }],
      })
    )
    const api = createDiscogsApi(freshClient())

    const release = await api.getRelease(7)

    expect(release.title).toBe("Speak No Evil")
    expect(release.year).toBeUndefined()
    expect(release.tracklist?.[0]).not.toHaveProperty("duration")
    expect(release.extraartists?.[0]).toEqual({ name: "Elvin Jones", role: "Drums" })
  })

  it("reports a success response that is not JSON as unusable", async () => {
    stubFetch(() => new Response("<html>maintenance</html>"))

    await expect(freshClient().request(rawRequest("masters/1"))).rejects.toBeInstanceOf(
      DiscogsResponseError
    )
  })

  it("drops fields the app does not use", async () => {
    stubFetch(() =>
      Response.json({ id: 7, title: "Speak No Evil", identifiers: [{ type: "Barcode" }] })
    )

    expect(await createDiscogsApi(freshClient()).getRelease(7)).toEqual({
      id: 7,
      title: "Speak No Evil",
    })
  })

  it("rejects payloads that do not match the schema", async () => {
    stubFetch(() => Response.json({ id: "not-a-number", title: 42 }))
    const api = createDiscogsApi(freshClient())

    const error = (await api
      .getMaster(9)
      .catch((value: unknown) => value)) as DiscogsResponseError

    expect(error).toBeInstanceOf(DiscogsResponseError)
    expect(error.status).toBe(502)
    expect(error.message).toContain("masters/9")
  })

  it("validates database search responses", async () => {
    stubFetch(() =>
      Response.json({
        pagination: { page: 1, pages: 1, items: 1, per_page: 5 },
        results: [{ id: 1, title: "Artist - Title", year: "1966", thumb: "" }],
      })
    )
    const api = createDiscogsApi(freshClient())

    const response = await api.search({ type: "release", per_page: 5, page: 1 })

    expect(response.results).toEqual([
      { id: 1, title: "Artist - Title", year: "1966", thumb: "" },
    ])
  })
})

const rawRequest = (path: DiscogsPath) => ({
  path,
  ttlMs: 60_000,
  decode: (value: unknown) => value,
})

function freshClient() {
  return createDiscogsClient(env, {
    cache: createMemoryCacheStore(),
    pending: new Map(),
  })
}

function stubFetch(handler: (url: URL) => Response) {
  const fetchMock = vi.fn(async (input: string | URL | Request) =>
    handler(new URL(input instanceof Request ? input.url : input.toString()))
  )
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}
