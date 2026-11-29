import { expect, test } from "@playwright/test"

test.describe("Smoke & Auth Redirects", () => {
  test("health endpoint responds with status payload", async ({ request }) => {
    const res = await request.get("/api/health")
    expect([200, 503]).toContain(res.status())
    const body = await res.json()
    expect(body).toHaveProperty("status")
  })

  test("redirects unauthenticated users from protected routes to sign-in", async ({
    page,
  }) => {
    await page.goto("/settings/account")
    await expect(page).toHaveURL(
      /\/auth\/sign-in\?redirectTo=%2Fsettings%2Faccount/
    )
  })
})
