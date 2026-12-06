import { describe, expect, it } from "vitest"

import { APP_ROUTES } from "@/constants/app-routes"
import { siteConfig } from "@/constants/config"
import {
  getAppNavigationItems,
  getMobileDockItems,
  isMoreNavActive,
} from "@/constants/navigation"

describe("app navigation config", () => {
  it("builds static IA without Home and without Notifications in Settings", () => {
    const nav = getAppNavigationItems(APP_ROUTES.SEARCH, { isAdmin: false })

    expect(nav.navMain.map((item) => item.title)).toEqual([
      "Notifications",
      "Search",
      "Compare",
    ])
    expect(nav.library.map((item) => item.title)).toEqual(["Watchlist"])
    expect(nav.settings.map((item) => item.title)).toEqual([
      "Account",
      "Security",
      "Preferences",
    ])
    expect(nav.admin).toEqual([])
  })

  it("includes admin only for admin users", () => {
    const adminNav = getAppNavigationItems(APP_ROUTES.ADMIN_USERS, {
      isAdmin: true,
    })
    const userNav = getAppNavigationItems(APP_ROUTES.ADMIN_USERS, {
      isAdmin: false,
    })

    expect(adminNav.admin[0]?.title).toBe("Admin")
    expect(adminNav.admin[0]?.items?.[0]?.isActive).toBe(true)
    expect(userNav.admin).toEqual([])
  })

  it("marks nested settings routes active on child and group context", () => {
    const nav = getAppNavigationItems(APP_ROUTES.SETTINGS_PREFERENCES, {
      isAdmin: false,
    })
    const prefs = nav.settings.find(
      (item) => item.url === APP_ROUTES.SETTINGS_PREFERENCES
    )
    const account = nav.settings.find((item) => item.url === APP_ROUTES.ACCOUNT)

    expect(prefs?.isActive).toBe(true)
    expect(account?.isActive).toBe(false)
  })

  it("uses explicit mobile dock order without Home", () => {
    const dock = getMobileDockItems(APP_ROUTES.SEARCH, { isAdmin: false })
    expect(dock.map((item) => item.url)).toEqual([
      APP_ROUTES.SEARCH,
      APP_ROUTES.COMPARE,
      APP_ROUTES.WATCHLIST,
      APP_ROUTES.SETTINGS_NOTIFICATIONS,
    ])
  })

  it("marks more nav active for settings/admin/research session routes", () => {
    expect(
      isMoreNavActive(APP_ROUTES.SETTINGS_SECURITY, { isAdmin: false })
    ).toBe(true)
    expect(isMoreNavActive(APP_ROUTES.ADMIN_USERS, { isAdmin: true })).toBe(
      true
    )
    expect(
      isMoreNavActive(APP_ROUTES.RESEARCH_SESSION("sess_123"), {
        isAdmin: false,
      })
    ).toBe(true)
    expect(
      isMoreNavActive(APP_ROUTES.SETTINGS_NOTIFICATIONS, { isAdmin: false })
    ).toBe(false)
  })

  it("keeps marketing header navigation focused on public discovery routes", () => {
    expect(siteConfig.navItems).toEqual([
      { href: APP_ROUTES.SEARCH, label: "Search" },
      { href: APP_ROUTES.RESEARCH, label: "Research" },
      { href: APP_ROUTES.COMPARE, label: "Compare" },
    ])
  })
})
