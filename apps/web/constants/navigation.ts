import { createElement } from "react"
import type { LucideIcon } from "lucide-react"
import {
  BookOpenIcon,
  BookmarkIcon,
  GitCompareIcon,
  SearchIcon,
  Settings2Icon,
  SparklesIcon,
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

export const appNavigation = {
  navMain: [
    {
      title: "Search",
      url: APP_ROUTES.SEARCH,
      icon: SearchIcon,
    },
    {
      title: "Research",
      url: APP_ROUTES.RESEARCH,
      icon: SparklesIcon,
    },
    {
      title: "Compare",
      url: APP_ROUTES.COMPARE,
      icon: GitCompareIcon,
    },
    {
      title: "Watchlist",
      url: APP_ROUTES.WATCHLIST,
      icon: BookmarkIcon,
    },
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
    {
      title: "Settings",
      url: APP_ROUTES.ACCOUNT,
      icon: BookOpenIcon,
      items: [
        {
          title: "Account",
          url: APP_ROUTES.ACCOUNT,
        },
        {
          title: "Security",
          url: APP_ROUTES.SETTINGS_SECURITY,
        },
      ],
    },
  ] satisfies AppNavItem[],

  projects: [] as AppProjectItem[],
  navSecondary: [] as AppSecondaryItem[],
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

/**
 * Builds active-aware navigation data shared by AppSidebar and MobileBottomNav.
 */
export function getAppNavigationItems(
  pathname: string,
  options?: { isAdmin?: boolean }
) {
  const isAdmin = options?.isAdmin ?? false
  const navMain = (appNavigation.navMain as AppNavItem[])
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
        items: item.items?.map((sub) => ({
          ...sub,
          isActive: matchesNavUrl(pathname, sub.url),
        })),
      }
    })

  const projects = appNavigation.projects.map((item) => {
    const Icon = item.icon
    return {
      name: item.name,
      url: item.url,
      icon: createElement(Icon),
      isActive: matchesNavUrl(pathname, item.url),
    }
  })

  const navSecondary = appNavigation.navSecondary.map((item) => {
    const Icon = item.icon
    return {
      title: item.title,
      url: item.url,
      icon: createElement(Icon),
      isActive: matchesNavUrl(pathname, item.url),
    }
  })

  return { navMain, projects, navSecondary }
}
