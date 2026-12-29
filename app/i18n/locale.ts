import {
  isApiErrorCode,
  type ApiErrorCode,
} from "../utils/apiErrors"
import { isOneOf } from "../utils/object"
import {
  en,
  ja,
  type MessageKey,
  type MessageParam,
  type Messages,
} from "./messages"

export const LOCALES = ["en", "ja"] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = "en"
export const LOCALE_COOKIE = "lang"

const dictionaries: Record<Locale, Messages> = { en, ja }
const INTL_LOCALES = {
  en: "en-US",
  ja: "ja-JP",
} as const satisfies Record<Locale, string>

/** A message takes a params object exactly when its text has placeholders. */
type TranslateArgs<Key extends MessageKey> = [MessageParam<Key>] extends [never]
  ? []
  : [params: Record<MessageParam<Key>, string | number>]

export type Translate = <Key extends MessageKey>(
  key: Key,
  ...args: TranslateArgs<Key>
) => string

export const isLocale = isOneOf(LOCALES)

export const createTranslator =
  (locale: Locale): Translate =>
  (key, ...[params = {}]: [params?: Record<string, string | number>]) =>
    dictionaries[locale][key].replace(/\{(\w+)\}/g, (placeholder, name: string) =>
      String(params[name] ?? placeholder)
    )

export const formatNumber = (locale: Locale, value: number) =>
  value.toLocaleString(INTL_LOCALES[locale])

export const formatDate = (locale: Locale, value: number | Date) =>
  new Date(value).toLocaleDateString(INTL_LOCALES[locale])

/** Reads the `lang` cookie from `document.cookie`. */
export function getLocaleFromCookie(cookie: string) {
  const value = cookie.match(/(?:^|;\s*)lang=([^;]+)/)?.[1]
  return isLocale(value) ? value : null
}

/** The first supported language in `navigator.languages` order. */
export const negotiateLocale = (languages: readonly string[]): Locale =>
  languages.map((tag) => tag.toLowerCase().split("-")[0]).find(isLocale) ??
  DEFAULT_LOCALE

export const buildLocaleCookie = (locale: Locale) =>
  `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax`

/** Localized text for an API error code, or the fallback for unknown codes. */
export const translateApiError = (
  t: Translate,
  code: ApiErrorCode | (string & {}) | undefined,
  fallback: string
) => (isApiErrorCode(code) ? t(`error.${code}`) : fallback)
