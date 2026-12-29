import { expect, test } from "@playwright/test"

test("runs every page under the content security policy", async ({ page }) => {
  const violations: string[] = []
  page.on("console", (message) => {
    if (/content security policy/i.test(message.text())) violations.push(message.text())
  })

  const response = await page.goto("/search")
  const policy = response?.headers()["content-security-policy"] ?? ""
  expect(policy).toContain("script-src 'self' 'sha256-")
  expect(policy).not.toMatch(/script-src[^;]*unsafe-inline/)
  expect(response?.headers()["x-frame-options"]).toBe("DENY")

  await page.getByRole("link", { name: "Albums crediting Tony Williams" }).click()
  await page.getByText("Miles Davis - Nefertiti").click()
  await expect(page.getByRole("heading", { name: "Performers" })).toBeVisible()
  await page.goto("/favorites")
  await expect(page.getByRole("heading", { level: 1, name: "Favorites" })).toBeVisible()

  expect(violations).toEqual([])
})

test("serves deep links to clients that are not browsers", async ({ request }) => {
  const page = await request.get("/search?credit=Tony+Williams")
  expect(page.status()).toBe(200)
  expect(page.headers()["content-type"]).toContain("text/html")
  expect(page.headers()["content-security-policy"]).toContain("script-src")

  // Answered with the app shell, which must not be cached as this script.
  const missing = await request.get("/assets/from-an-older-build.js")
  expect(missing.headers()["cache-control"]).toBe("public, max-age=0, must-revalidate")

  const api = await request.get("/api/unknown")
  expect(api.status()).toBe(404)
  expect(await api.json()).toMatchObject({ code: "not_found" })
})
