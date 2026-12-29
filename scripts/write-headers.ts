/**
 * Writes `build/client/_headers` after `react-router build`. Pages are served
 * straight from Cloudflare's static assets, so their security headers cannot
 * come from the Worker. The CSP allows the inline scripts of this exact build
 * by hash.
 *
 *   node scripts/write-headers.ts
 */
import { createHash } from "node:crypto"
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import {
  buildPagePolicy,
  PAGE_HEADERS,
  type ScriptHash,
} from "../app/server/securityHeaders.ts"

const INLINE_SCRIPT = /<script\b(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi

export const hashInlineScripts = (html: string): ScriptHash[] =>
  [...html.matchAll(INLINE_SCRIPT)].map(
    ([, source = ""]): ScriptHash =>
      `'sha256-${createHash("sha256").update(source).digest("base64")}'`
  )

type HeaderRules = Record<`/${string}`, Readonly<Record<string, string>>>

export const serializeHeaderRules = (rules: HeaderRules) =>
  Object.entries(rules)
    .map(([path, headers]) =>
      [
        path,
        ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`),
      ].join("\n")
    )
    .join("\n\n")
    .concat("\n")

/** Cloudflare reads at most 100 rules per file. */
const MAX_ASSET_RULES = 95

/**
 * `assets` are the names of Vite's content-hashed files. They are listed one
 * by one because a missing file is answered with `index.html`: a rule for
 * `/assets/*` would let browsers keep that HTML as a script for a year.
 */
export const buildHeadersFile = (html: string, assets: readonly string[]) =>
  serializeHeaderRules({
    "/*": {
      ...PAGE_HEADERS,
      "Content-Security-Policy": buildPagePolicy(hashInlineScripts(html)),
    },
    ...Object.fromEntries(
      assets
        .slice(0, MAX_ASSET_RULES)
        .map((name) => [
          `/assets/${name}`,
          { "Cache-Control": "public, max-age=31536000, immutable" },
        ])
    ),
  })

if (import.meta.main) {
  const clientDir = join(import.meta.dirname, "..", "build", "client")
  const html = readFileSync(join(clientDir, "index.html"), "utf8")
  // Largest first: past the rule limit, only small files need revalidation.
  const sizeOf = (name: string) => statSync(join(clientDir, "assets", name)).size
  const assets = readdirSync(join(clientDir, "assets")).toSorted(
    (left, right) => sizeOf(right) - sizeOf(left)
  )
  writeFileSync(join(clientDir, "_headers"), buildHeadersFile(html, assets))
}
