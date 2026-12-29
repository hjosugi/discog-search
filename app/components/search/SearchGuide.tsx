import { Box, Heading, Link, Text, VStack } from "@chakra-ui/react"
import { Link as RouterLink } from "react-router"

import { useI18n } from "~/i18n/I18nProvider"
import { SAMPLE_SEARCHES } from "~/utils/sampleSearches"
import { buildSearchHref } from "~/utils/searchState"

/** Shown before the first search: sample searches with their full URLs. */
export function SearchGuide() {
  const { t } = useI18n()
  const { origin } = window.location

  return (
    <Box
      mt={5}
      bg="bg.surface"
      borderWidth="1px"
      borderColor="border.default"
      borderRadius="md"
      p={{ base: 4, md: 5 }}
    >
      <Heading as="h2" size="sm">
        {t("results.guide.title")}
      </Heading>
      <Text color="text.muted" fontSize="sm" mt={1}>
        {t("results.guide.examples")}
      </Text>
      <VStack as="ul" listStyleType="none" align="stretch" spacing={3} mt={4}>
        {SAMPLE_SEARCHES.map(({ label, criteria }) => {
          const href = buildSearchHref(criteria)

          return (
            <Box as="li" key={label}>
              <Link
                as={RouterLink}
                to={href}
                color="text.link"
                fontWeight="medium"
                display="inline-flex"
                alignItems={{ base: "flex-end", md: "center" }}
                minH={{ base: "44px", md: "auto" }}
              >
                {t(label)}
              </Link>
              <Text
                as="code"
                display="block"
                color="text.muted"
                fontSize="sm"
                overflowWrap="anywhere"
              >
                {origin}
                {href}
              </Text>
            </Box>
          )
        })}
      </VStack>
    </Box>
  )
}
