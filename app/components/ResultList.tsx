import {
  Badge,
  Box,
  HStack,
  Image,
  Skeleton,
  SkeletonText,
  Spinner,
  Text,
  VStack,
  Wrap,
  WrapItem,
} from "@chakra-ui/react"
import { compact, uniq } from "es-toolkit"
import { Link } from "react-router"

import { useI18n } from "../i18n/I18nProvider"
import type { SearchResult } from "../types"
import type { FavoriteAlbumInput } from "../utils/favorites"
import { withQuery } from "../utils/href"
import { defined } from "../utils/object"
import {
  buildSearchParams,
  hasSearchCriteria,
  type SearchPagination,
  type SearchState,
} from "../utils/searchState"
import { AppIcon } from "./AppIcon"
import { FavoriteButton } from "./FavoriteButton"
import { EmptySearchState } from "./search/EmptySearchState"
import { PaginationFooter, PaginationSummary } from "./search/ResultPagination"
import { SearchGuide } from "./search/SearchGuide"

export function ResultList({
  results,
  searchState,
  pagination,
}: {
  results: SearchResult[]
  searchState: SearchState
  pagination: SearchPagination
}) {
  if (results.length === 0) {
    return hasSearchCriteria(searchState) ? (
      <EmptySearchState searchState={searchState} />
    ) : (
      <SearchGuide />
    )
  }

  return (
    <Box mt={5}>
      <PaginationSummary resultsCount={results.length} pagination={pagination} />
      {results.map((result) => {
        const summary = buildSummary(result)

        return (
          <Box
            key={result.id}
            mb={3}
            bg="bg.surface"
            borderWidth="1px"
            borderColor="border.default"
            borderRadius="md"
            transition="border-color 120ms ease, box-shadow 120ms ease"
            _hover={{ borderColor: "border.hover", boxShadow: "sm" }}
            display="flex"
            alignItems="flex-start"
          >
            <Box flex="1" minW={0}>
              <Link to={buildResultHref(result, searchState)}>
                <HStack align="start" spacing={3} p={3}>
                  {result.thumb ? (
                    <Image
                      src={result.thumb}
                      alt=""
                      boxSize={{ base: "56px", md: "64px" }}
                      objectFit="cover"
                      borderRadius="sm"
                      flexShrink={0}
                    />
                  ) : (
                    <Box
                      alignItems="center"
                      boxSize={{ base: "56px", md: "64px" }}
                      bg="bg.muted"
                      borderRadius="sm"
                      color="text.icon"
                      display="flex"
                      flexShrink={0}
                      justifyContent="center"
                    >
                      <AppIcon name="disc" size={24} />
                    </Box>
                  )}
                  <VStack align="stretch" spacing={2} flex="1" minW={0}>
                    <HStack align="start" justify="space-between" spacing={3}>
                      <Box minW={0}>
                        <Text as="h3" fontSize="md" fontWeight="semibold" noOfLines={2}>
                          {result.title}
                        </Text>
                        {summary && (
                          <HStack color="text.muted" spacing={1} mt={1}>
                            <AppIcon name="tag" size={13} />
                            <Text fontSize="sm" noOfLines={1}>
                              {summary}
                            </Text>
                          </HStack>
                        )}
                      </Box>
                      <Text color="text.icon" flexShrink={0} mt={1}>
                        <AppIcon name="external" size={15} />
                      </Text>
                    </HStack>
                    <Wrap spacing={1}>
                      {buildTags(result).map((tag) => (
                        <WrapItem key={tag}>
                          <Badge
                            bg="bg.muted"
                            color="text.secondary"
                            fontWeight="medium"
                            textTransform="none"
                          >
                            {tag}
                          </Badge>
                        </WrapItem>
                      ))}
                    </Wrap>
                  </VStack>
                </HStack>
              </Link>
            </Box>
            <FavoriteButton
              album={toFavoriteInput(result, searchState)}
              flexShrink={0}
              mt={2}
              mr={2}
            />
          </Box>
        )
      })}
      <PaginationFooter pagination={pagination} searchState={searchState} />
    </Box>
  )
}

export function ResultListSkeleton() {
  const { t } = useI18n()

  return (
    <Box mt={5} role="status" aria-live="polite">
      <HStack color="text.muted" mb={3} spacing={2}>
        <Spinner size="sm" />
        <Text fontSize="sm" fontWeight="medium">
          {t("results.searching")}
        </Text>
      </HStack>
      {[0, 1, 2].map((item) => (
        <Box
          key={item}
          mb={3}
          bg="bg.surface"
          borderWidth="1px"
          borderColor="border.default"
          borderRadius="md"
          p={3}
        >
          <HStack align="start" spacing={3}>
            <Skeleton
              borderRadius="sm"
              flexShrink={0}
              h={{ base: "56px", md: "64px" }}
              w={{ base: "56px", md: "64px" }}
            />
            <Box flex="1" minW={0} pt={1}>
              <SkeletonText noOfLines={2} spacing={3} skeletonHeight={3} />
              <HStack mt={4} spacing={2}>
                <Skeleton borderRadius="sm" h="18px" w="56px" />
                <Skeleton borderRadius="sm" h="18px" w="72px" />
                <Skeleton borderRadius="sm" h="18px" w="48px" />
              </HStack>
            </Box>
          </HStack>
        </Box>
      ))}
    </Box>
  )
}

const toFavoriteInput = (
  { id, type, title, year, thumb }: SearchResult,
  { credit, song }: SearchState
): FavoriteAlbumInput =>
  defined({
    id: String(id),
    kind: type === "release" ? "release" : "master",
    title,
    year,
    thumb: thumb || undefined,
    credit: credit || undefined,
    song: song || undefined,
  })

function buildResultHref(result: SearchResult, searchState: SearchState) {
  const params = buildSearchParams(searchState)
  if (result.type === "release") params.set("kind", "release")
  return withQuery(`/search/${result.id}`, params)
}

const buildSummary = ({ year, country, label, catno }: SearchResult) =>
  [year, country, label?.find(Boolean), catno].filter(Boolean).join(" / ")

const buildTags = ({ format, genre, style }: SearchResult) =>
  uniq(compact([format, genre, style].map((values) => values?.find(Boolean))))
