import { createElement } from "react"
import type { LucideIcon } from "lucide-react"
import {
  BellIcon,
  BookmarkIcon,
  GitCompareIcon,
  SearchIcon,
  Settings2Icon,
  ShieldIcon,
  SlidersHorizontalIcon,
  UserIcon,
} from "lucide-react"

import { APP_ROUTES } from "@/constants/app-routes"

export interface AppNavSubItem {
  title: string
  url: string
}

export interface AppNavItem {
  title: string
  url: string
  icon: LucideIcon
  requiresAdmin?: boolean
  items?: AppNavSubItem[]
}

export interface AppProjectItem {
  name: string
  url: string
  icon: LucideIcon
}

export interface AppSecondaryItem {
  title: string
  url: string
  icon: LucideIcon
}

export interface AppNavigationConfig {
  navMain: AppNavItem[]
  library: AppNavItem[]
  admin: AppNavItem[]
  settings: AppNavItem[]
  projects: AppProjectItem[]
  navSecondary: AppSecondaryItem[]
  mobileDock: readonly string[]
}

export const appNavigation: AppNavigationConfig = {
  navMain: [
    {
      title: "Notifications",
      url: APP_ROUTES.SETTINGS_NOTIFICATIONS,
      icon: BellIcon,
    },
    {
      title: "Search",
      url: APP_ROUTES.SEARCH,
      icon: SearchIcon,
    },
    {
      title: "Compare",
      url: APP_ROUTES.COMPARE,
      icon: GitCompareIcon,
    },
  ],
  library: [
    {
      title: "Watchlist",
      url: APP_ROUTES.WATCHLIST,
      icon: BookmarkIcon,
    },
  ],
  admin: [
    {
      title: "Admin",
      url: APP_ROUTES.ADMIN_USERS,
      icon: Settings2Icon,
      requiresAdmin: true,
      items: [
        {
          title: "Users",
          url: APP_ROUTES.ADMIN_USERS,
        },
      ],
    },
  ],
  settings: [
    {
      title: "Account",
      url: APP_ROUTES.ACCOUNT,
      icon: UserIcon,
    },
    {
      title: "Security",
      url: APP_ROUTES.SETTINGS_SECURITY,
      icon: ShieldIcon,
    },
    {
      title: "Preferences",
      url: APP_ROUTES.SETTINGS_PREFERENCES,
      icon: SlidersHorizontalIcon,
    },
  ],
  projects: [],
  navSecondary: [],
  mobileDock: [
    APP_ROUTES.SEARCH,
    APP_ROUTES.COMPARE,
    APP_ROUTES.WATCHLIST,
    APP_ROUTES.SETTINGS_NOTIFICATIONS,
  ],
}

/**
 * Matches a navigation URL against the current Next.js pathname.
 */
export function matchesNavUrl(pathname: string, url: string): boolean {
  return (
    pathname === url ||
    (url !== "#" && url !== "/" && pathname.startsWith(url + "/"))
  )
}

type MappedNavItem = {
  title: string
  url: string
  icon: ReturnType<typeof createElement>
  isActive: boolean
  items?: Array<{ title: string; url: string; isActive: boolean }>
}

function mapNavItems(
  items: AppNavItem[],
  pathname: string,
  isAdmin: boolean
): MappedNavItem[] {
  return items
    .filter((item) => !item.requiresAdmin || isAdmin)
    .map((item) => {
      const Icon = item.icon
      const isSelfActive = matchesNavUrl(pathname, item.url)
      const isChildActive = Boolean(
        item.items?.some((sub) => matchesNavUrl(pathname, sub.url))
      )
      return {
        title: item.title,
        url: item.url,
        icon: createElement(Icon),
        isActive: isSelfActive || isChildActive,
        ...(item.items
          ? {
              items: item.items.map((sub) => ({
                ...sub,
                isActive: matchesNavUrl(pathname, sub.url),
              })),
            }
          : {}),
      }
    })
}

function mapSecondaryItems(items: AppSecondaryItem[], pathname: string) {
  return items.map((item) => {
    const Icon = item.icon
    return {
      title: item.title,
      url: item.url,
      icon: createElement(Icon),
      isActive: matchesNavUrl(pathname, item.url),
    }
  })
}

export function getAppNavigationItems(
  pathname: string,
  options?: { isAdmin?: boolean }
) {
  const isAdmin = options?.isAdmin ?? false
  const navMain = mapNavItems(appNavigation.navMain, pathname, isAdmin)
  const library = mapNavItems(appNavigation.library, pathname, isAdmin)
  const admin = mapNavItems(appNavigation.admin, pathname, isAdmin)
  const settings = mapNavItems(appNavigation.settings, pathname, isAdmin)
  const projects = appNavigation.projects.map((item) => {
    const Icon = item.icon
    return {
      name: item.name,
      url: item.url,
      icon: createElement(Icon),
      isActive: matchesNavUrl(pathname, item.url),
    }
  })
  const navSecondary = mapSecondaryItems(appNavigation.navSecondary, pathname)

  return { navMain, library, admin, settings, projects, navSecondary }
}

export function getMobileDockItems(
  pathname: string,
  options?: { isAdmin?: boolean }
) {
  const { navMain, library } = getAppNavigationItems(pathname, options)
  const dockCandidates = [...navMain, ...library]
  return appNavigation.mobileDock
    .map((url) => dockCandidates.find((item) => item.url === url))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
}

export function isMoreNavActive(
  pathname: string,
  options?: { isAdmin?: boolean }
) {
  const { admin, settings, navSecondary, projects } = getAppNavigationItems(
    pathname,
    options
  )
  const groups: Array<{
    isActive: boolean
    items?: Array<{ isActive: boolean }>
  }> = [...admin, ...settings, ...navSecondary]
  const isRecentResearchSession = pathname.startsWith(`${APP_ROUTES.RESEARCH}/`)
  return (
    isRecentResearchSession ||
    groups.some(
      (item) =>
        item.isActive || (item.items?.some((sub) => sub.isActive) ?? false)
    ) ||
    projects.some((item) => item.isActive)
  )
}
