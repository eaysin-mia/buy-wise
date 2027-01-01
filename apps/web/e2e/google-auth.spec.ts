import { viewPaths } from "@better-auth-ui/core"
import { expect, test } from "@playwright/test"

import { API_ROUTES } from "@/constants/api-routes"
import { APP_ROUTES } from "@/constants/app-routes"

test.describe("Google authentication", () => {
  test.beforeEach(async ({ page }) => {
    await page.route(`**${API_ROUTES.AUTH_SESSION}`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "null",
      })
    })
  })

  test("shows Google sign-in and keeps the email/password flow available", async ({
    page,
  }) => {
    await page.goto(APP_ROUTES.SIGN_IN)

    await expect(
      page.getByRole("button", { name: /continue with google/i })
    ).toBeVisible()
    await expect(page.getByLabel(/email/i)).toBeVisible()
    await expect(page.getByRole("textbox", { name: /password/i })).toBeVisible()
  })

  test("starts Google auth from sign-up without contacting Google", async ({
    page,
  }) => {
    await page.route(`**${API_ROUTES.AUTH_SOCIAL_SIGN_IN}`, async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ message: "Provider unavailable" }),
      })
    })
    await page.goto(APP_ROUTES.SIGN_UP)

    const requestPromise = page.waitForRequest(
      (request) =>
        new URL(request.url()).pathname === API_ROUTES.AUTH_SOCIAL_SIGN_IN
    )
    await page.getByRole("button", { name: /continue with google/i }).click()

    const request = await requestPromise
    expect(request.method()).toBe("POST")
    expect(request.postDataJSON()).toMatchObject({ provider: "google" })
    await expect(page.getByLabel(/email/i)).toBeVisible()
    await expect(page.getByRole("textbox", { name: /password/i })).toBeVisible()
  })

  test("shows the existing signed-out recovery view after OAuth cancellation", async ({
    page,
  }) => {
    await page.goto(
      `${APP_ROUTES.AUTH}/${viewPaths.auth.error}?error=access_denied`
    )

    await expect(
      page.getByRole("button", { name: /^sign in$/i })
    ).toBeVisible()
  })

  test("keeps sign-in available when the Google auth request fails", async ({
    page,
  }) => {
    await page.route(`**${API_ROUTES.AUTH_SOCIAL_SIGN_IN}`, async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ message: "Provider unavailable" }),
      })
    })
    await page.goto(APP_ROUTES.SIGN_IN)

    const requestPromise = page.waitForRequest(
      (request) =>
        new URL(request.url()).pathname === API_ROUTES.AUTH_SOCIAL_SIGN_IN
    )
    await page.getByRole("button", { name: /continue with google/i }).click()
    await requestPromise

    await expect(page).toHaveURL(new RegExp(`${APP_ROUTES.SIGN_IN}$`))
    await expect(
      page.getByRole("button", { name: /continue with google/i })
    ).toBeVisible()
    await expect(page.getByLabel(/email/i)).toBeVisible()
  })
})
