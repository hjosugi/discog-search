import { describe, expect, it } from "vitest"

import { buildHeadersFile, hashInlineScripts } from "./write-headers"

const html =
  '<html><script>alert(1)</script><script type="module" src="/assets/a.js"></script></html>'

describe("hashInlineScripts", () => {
  it("hashes inline scripts and skips external ones", () => {
    // printf 'alert(1)' | openssl dgst -sha256 -binary | base64
    expect(hashInlineScripts(html)).toEqual([
      "'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI='",
    ])
  })
})

describe("buildHeadersFile", () => {
  const file = buildHeadersFile(html, ["root-abc.js"])

  it("allows only same-origin and hashed scripts", () => {
    expect(file).toContain(
      "script-src 'self' 'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI=';"
    )
    expect(file).not.toMatch(/script-src[^;]*unsafe-inline/)
  })

  it("stays within Cloudflare's 2,000 character line limit", () => {
    expect(Math.max(...file.split("\n").map((line) => line.length))).toBeLessThan(2000)
  })

  it("caches existing assets for a year and stays under 100 rules", () => {
    expect(file).toContain(
      "/assets/root-abc.js\n  Cache-Control: public, max-age=31536000, immutable"
    )
    expect(file).not.toContain("/assets/*")

    const many = buildHeadersFile(
      html,
      Array.from({ length: 300 }, (_, index) => `${index}.js`)
    )
    expect(many.match(/^\//gm)?.length).toBeLessThanOrEqual(100)
  })
})
