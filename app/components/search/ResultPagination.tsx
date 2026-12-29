import { Badge, Box, Button, HStack, Text } from "@chakra-ui/react"
import { Link } from "react-router"

import { AppIcon } from "../AppIcon"
import { useI18n } from "~/i18n/I18nProvider"
import {
  buildSearchHref,
  type SearchPagination,
  type SearchState,
} from "~/utils/searchState"

export function PaginationSummary({
  resultsCount,
  pagination: { page, totalItems },
}: {
  resultsCount: number
  pagination: SearchPagination
}) {
  const { t, formatNumber } = useI18n()
  const total = Math.max(totalItems, resultsCount)

  if (page === 1 && total === resultsCount) return null

  return (
    <HStack justify="space-between" align="center" mb={3} spacing={3}>
      <Text color="text.muted" fontSize="sm">
        {t("results.showing", {
          count: formatNumber(resultsCount),
          total: formatNumber(total),
        })}
      </Text>
      {page > 1 ? (
        <Badge colorScheme="blue" textTransform="none">
          {t("results.pagesLoaded", { count: page })}
        </Badge>
      ) : null}
    </HStack>
  )
}

export function PaginationFooter({
  pagination: { page, totalPages, totalItems, reachedPageLimit },
  searchState,
}: {
  pagination: SearchPagination
  searchState: SearchState
}) {
  const { t, formatNumber } = useI18n()
  const hasNextPage = page < totalPages && !reachedPageLimit

  if (!hasNextPage && !reachedPageLimit) return null

  return (
    <Box
      bg="bg.surface"
      borderWidth="1px"
      borderColor="border.default"
      borderRadius="md"
      mt={4}
      p={3}
      textAlign="center"
    >
      {hasNextPage ? (
        <Button
          as={Link}
          to={buildSearchHref({ ...searchState, page: page + 1 })}
          colorScheme="blue"
          leftIcon={<AppIcon name="search" size={15} />}
          variant="outline"
        >
          {t("results.loadMore")}
        </Button>
      ) : (
        <Text color="text.muted" fontSize="sm">
          {t("results.pageLimit", { total: formatNumber(totalItems) })}
        </Text>
      )}
    </Box>
  )
}
