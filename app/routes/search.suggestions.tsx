import type { Route } from "./+types/search.suggestions"
import type { SuggestionApiData } from "../server/data"
import { api, toQueryObject } from "../utils/apiClient"

/** Suggestions are best-effort: a failed request simply suggests nothing. */
export async function clientLoader({
  request,
}: Route.ClientLoaderArgs): Promise<SuggestionApiData> {
  const { data } = await api.api.suggestions.get({
    query: toQueryObject(new URL(request.url).searchParams),
  })
  return data ?? { suggestions: [] }
}
