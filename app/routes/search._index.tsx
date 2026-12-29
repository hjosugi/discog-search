import { useMemo } from "react"
import { useNavigation, useSearchParams } from "react-router"
import {
  Alert,
  AlertDescription,
  AlertIcon,
  Box,
  Heading,
  HStack,
  Text,
  VisuallyHidden,
} from "@chakra-ui/react"

import type { Route } from "./+types/search._index"
import { AppIcon } from "../components/AppIcon"
import { ResultList, ResultListSkeleton } from "../components/ResultList"
import { SearchForm } from "../components/search/SearchForm"
import { SearchHistoryPanel } from "../components/search/SearchHistoryPanel"
import { useSearchHistory } from "../hooks/useSearchHistory"
import { getActiveLocale, useI18n } from "../i18n/I18nProvider"
import {
  createTranslator,
  formatNumber,
  translateApiError,
  type Translate,
} from "../i18n/locale"
import type { SearchApiData } from "../server/data"
import { api, toQueryObject } from "../utils/apiClient"
import { getApiErrorCode, type ApiErrorCode } from "../utils/apiErrors"
import { buildPageMeta, compactText } from "../utils/pageMeta"
import {
  buildSearchParams,
  DEFAULT_PAGINATION,
  formatSearchCriteria,
  getSearchState,
  hasSearchCriteria,
  toCriteria,
} from "../utils/searchState"

type LoaderData = Omit<SearchApiData, "errorCode"> & {
  errorCode?: ApiErrorCode | "search_failed"
}

export function meta({ loaderData: data, location }: Route.MetaArgs) {
  const locale = getActiveLocale()
  const t = createTranslator(locale)
  const searchState = getSearchState(new URLSearchParams(location.search))
  const criteria = formatSearchCriteria(searchState, t)
  const title = criteria
    ? `${criteria} | ${t("app.name")}`
    : t("search.meta.defaultTitle")
  const resultCount = data.pagination.totalItems || data.results.length
  const description = criteria
    ? t("search.meta.description", {
        prefix: resultCount
          ? t("search.meta.matches", { count: formatNumber(locale, resultCount) })
          : t("search.meta.searchFor"),
        criteria,
      })
    : t("search.meta.defaultDescription")

  return buildPageMeta({
    title,
    description: compactText(description),
  })
}

export async function clientLoader({
  request,
}: Route.ClientLoaderArgs): Promise<LoaderData> {
  const { data, error } = await api.api.search.get({
    query: toQueryObject(new URL(request.url).searchParams),
  })

  return (
    data ?? {
      results: [],
      pagination: DEFAULT_PAGINATION,
      errorCode: getApiErrorCode(error.value) ?? "search_failed",
    }
  )
}

export default function SearchPage({ loaderData }: Route.ComponentProps) {
  const { results, pagination, errorCode } = loaderData
  const { t, formatNumber: formatCount } = useI18n()
  const [searchParams] = useSearchParams()
  const navigation = useNavigation()
  const submittedState = getSearchState(searchParams)
  const historyKey = buildSearchParams(toCriteria(submittedState)).toString()
  const activeSearch = useMemo(
    () => toCriteria(getSearchState(new URLSearchParams(historyKey))),
    [historyKey]
  )
  const searchHistory = useSearchHistory(activeSearch)

  const isSearchPending =
    navigation.state === "loading" && navigation.location.pathname === "/search"
  const headingSummary = getHeadingSummary(
    results.length,
    pagination.totalItems,
    hasSearchCriteria(submittedState),
    t,
    formatCount
  )
  const errorText =
    errorCode && translateApiError(t, errorCode, t("error.searchFailed"))

  return (
    <Box maxW="980px" mx="auto">
      <HStack spacing={3} mb={5} align="center">
        <Text color="text.accent">
          <AppIcon name="search" size={20} />
        </Text>
        <Box>
          <Heading as="h1" size="md">
            {t("search.heading")}
          </Heading>
          <Text fontSize="sm" color="text.muted" role="status">
            {isSearchPending ? t("search.summary.searching") : headingSummary}
          </Text>
        </Box>
      </HStack>

      <SearchForm
        submittedState={submittedState}
        isSearchPending={isSearchPending}
      />

      <SearchHistoryPanel
        entries={searchHistory.entries}
        onClear={searchHistory.clearEntries}
        onRemove={searchHistory.removeEntry}
      />

      <Box as="section" aria-labelledby="search-results-heading" mt={4}>
        <VisuallyHidden as="h2" id="search-results-heading">
          {t("results.heading")}
        </VisuallyHidden>
        {isSearchPending ? (
          <ResultListSkeleton />
        ) : (
          <>
            {errorText && (
              <Alert status="warning" mb={3} borderRadius="md">
                <AlertIcon />
                <AlertDescription>{errorText}</AlertDescription>
              </Alert>
            )}
            {results.length > 0 || !errorText ? (
              <ResultList
                results={results}
                searchState={submittedState}
                pagination={pagination}
              />
            ) : null}
          </>
        )}
      </Box>
    </Box>
  )
}

function getHeadingSummary(
  resultsCount: number,
  totalItems: number,
  hasSearched: boolean,
  t: Translate,
  formatCount: (value: number) => string
) {
  if (resultsCount > 0) {
    const total = Math.max(resultsCount, totalItems)
    return resultsCount === total
      ? t("search.summary.results", { count: formatCount(resultsCount) })
      : t("search.summary.partial", {
          count: formatCount(resultsCount),
          total: formatCount(total),
        })
  }

  return hasSearched ? t("search.summary.none") : t("search.summary.idle")
}
