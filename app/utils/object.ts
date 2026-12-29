import { pickBy } from "es-toolkit"

import type { Defined } from "./types"

/**
 * Drops keys whose value is undefined, which `exactOptionalPropertyTypes`
 * treats differently from a missing key. The cast is the one place where the
 * runtime filter and its type-level counterpart are tied together.
 */
export const defined = <const T extends object>(value: T) =>
  pickBy(value as Record<string, unknown>, (item) => item !== undefined) as Defined<T>

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** Type guard for membership in a literal tuple, e.g. `isOneOf(LOCALES)`. */
export const isOneOf =
  <const T extends readonly string[]>(values: T) =>
  (value: unknown): value is T[number] =>
    typeof value === "string" && values.includes(value)
