import { mapValues } from "es-toolkit"
import type { Static, TSchema } from "@sinclair/typebox"

import type { SearchParam } from "../../types"
import type { DiscogsClient, DiscogsPath, DiscogsQuery } from "./client"
import {
  DiscogsMasterSchema,
  DiscogsReleaseSchema,
  DiscogsSearchResponseSchema,
  MasterVersionsResponseSchema,
  parseDiscogsResponse,
} from "./schemas"

const MINUTE_MS = 60 * 1000

type EndpointRequest = { path: DiscogsPath; query?: DiscogsQuery }

type Endpoint = {
  schema: TSchema
  /** How long a response is reused before Discogs is asked again. */
  ttlMs: number
  request: (...args: never[]) => EndpointRequest
}

/**
 * The Discogs endpoints this app calls. `DiscogsApi` and its return types are
 * derived from this table, so adding an endpoint means adding one entry.
 */
const ENDPOINTS = {
  search: {
    schema: DiscogsSearchResponseSchema,
    ttlMs: 10 * MINUTE_MS,
    request: (query: SearchParam) => ({ path: "database/search", query }),
  },
  // Album records rarely change, so they are kept longer than search results.
  getMaster: {
    schema: DiscogsMasterSchema,
    ttlMs: 60 * MINUTE_MS,
    request: (id: number) => ({ path: `masters/${id}` }),
  },
  getRelease: {
    schema: DiscogsReleaseSchema,
    ttlMs: 60 * MINUTE_MS,
    request: (id: number) => ({ path: `releases/${id}` }),
  },
  getMasterVersions: {
    schema: MasterVersionsResponseSchema,
    ttlMs: 60 * MINUTE_MS,
    request: (id: number, { page, perPage }: { page: number; perPage: number }) => ({
      path: `masters/${id}/versions`,
      query: { page, per_page: perPage, sort: "released", sort_order: "asc" },
    }),
  },
} as const satisfies Record<string, Endpoint>

type Endpoints = typeof ENDPOINTS

/**
 * Typed Discogs endpoints. Every function resolves to a payload that matches
 * its schema or rejects with a `DiscogsFetchError` subclass.
 */
export type DiscogsApi = {
  [Name in keyof Endpoints]: (
    ...args: Parameters<Endpoints[Name]["request"]>
  ) => Promise<Static<Endpoints[Name]["schema"]>>
}

export const createDiscogsApi = (client: DiscogsClient): DiscogsApi =>
  // `mapValues` cannot express "each key keeps its own signature", so the
  // mapped type above is asserted here once instead of at every call site.
  mapValues(
    ENDPOINTS as Record<string, Endpoint>,
    ({ schema, ttlMs, request }) =>
      (...args: never[]) => {
        const { path, query = {} } = request(...args)
        return client.request({
          path,
          query,
          ttlMs,
          decode: (value) => parseDiscogsResponse(schema, value, path),
        })
      }
  ) as DiscogsApi
