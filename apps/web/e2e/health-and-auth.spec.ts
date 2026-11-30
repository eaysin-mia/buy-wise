import { expect, test } from "@playwright/test"

import { APP_ROUTES } from "@/constants/app-routes"

test.describe("Auth Redirects", () => {
  test("redirects unauthenticated users from protected routes to sign-in", async ({
    page,
  }) => {
    await page.goto(APP_ROUTES.ACCOUNT)
    const expectedRedirect = `${APP_ROUTES.SIGN_IN}?redirectTo=${encodeURIComponent(APP_ROUTES.ACCOUNT)}`
    await expect(page).toHaveURL(
      new RegExp(`${expectedRedirect.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`)
    )
  })
})
