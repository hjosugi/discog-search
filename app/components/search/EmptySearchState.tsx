import { Box, Heading, HStack, Text, VStack, Wrap, WrapItem } from "@chakra-ui/react"
import { Link } from "react-router"

import { AppIcon } from "../AppIcon"
import { useI18n } from "~/i18n/I18nProvider"
import {
  buildSearchHref,
  hasSearchCriteria,
  PRIMARY_FIELDS,
  type PrimaryField,
  type SearchState,
} from "~/utils/searchState"

const FIELD_MESSAGES = {
  credit: { summary: "results.empty.credit", remove: "results.empty.removeCredit" },
  song: { summary: "results.empty.song", remove: "results.empty.removeSong" },
  genre: { summary: "results.empty.genre", remove: "results.empty.removeGenre" },
} as const satisfies Record<
  PrimaryField,
  {
    summary: `results.empty.${PrimaryField}`
    remove: `results.empty.remove${Capitalize<PrimaryField>}`
  }
>

export function EmptySearchState({ searchState }: { searchState: SearchState }) {
  const { t } = useI18n()
  const usedFields = PRIMARY_FIELDS.filter((field) => searchState[field])
  const summary =
    usedFields
      .map((field) => t(FIELD_MESSAGES[field].summary, { value: searchState[field] }))
      .join(", ") || t("results.empty.thisSearch")

  return (
    <Box
      mt={5}
      bg="bg.surface"
      borderWidth="1px"
      borderColor="border.default"
      borderRadius="md"
      p={{ base: 4, md: 5 }}
    >
      <HStack align="start" spacing={3}>
        <Box
          alignItems="center"
          bg="bg.muted"
          borderRadius="md"
          color="text.subtle"
          display="flex"
          flexShrink={0}
          h="40px"
          justifyContent="center"
          w="40px"
        >
          <AppIcon name="search" size={20} />
        </Box>
        <Box minW={0}>
          <Heading as="h2" size="sm">
            {t("results.empty.title", { summary })}
          </Heading>
          <VStack align="stretch" color="text.muted" fontSize="sm" mt={2} spacing={1}>
            <Text>{t("results.empty.spelling")}</Text>
            <Text>{t("results.empty.single")}</Text>
            {searchState.genre ? <Text>{t("results.empty.genreHint")}</Text> : null}
          </VStack>
          {usedFields.length > 0 ? (
            <Wrap mt={4} spacing={2}>
              {usedFields.map((field) => (
                <WrapItem key={field}>
                  <Box
                    as={Link}
                    to={buildRelaxedSearchHref(searchState, field)}
                    bg="bg.subtle"
                    borderWidth="1px"
                    borderColor="border.default"
                    borderRadius="md"
                    color="text.secondary"
                    fontSize="sm"
                    fontWeight="medium"
                    px={3}
                    py={2}
                    _hover={{ bg: "bg.selected", borderColor: "border.selected" }}
                  >
                    {t(FIELD_MESSAGES[field].remove)}
                  </Box>
                </WrapItem>
              ))}
            </Wrap>
          ) : null}
        </Box>
      </HStack>
    </Box>
  )
}

/** The same search from page 1 without one field. */
function buildRelaxedSearchHref(searchState: SearchState, omitted: PrimaryField) {
  const relaxed = { ...searchState, [omitted]: "", page: 1 }
  // A role filter means nothing once there is nothing left to search for.
  return buildSearchHref(
    hasSearchCriteria(relaxed) ? relaxed : { ...relaxed, role: "" }
  )
}
