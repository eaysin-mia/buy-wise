import { createElement } from "react"
import type { LucideIcon } from "lucide-react"
import {
  BookOpenIcon,
  FrameIcon,
  LifeBuoyIcon,
  MapIcon,
  MessageSquareIcon,
  PieChartIcon,
  SendIcon,
  Settings2Icon,
  TableIcon,
  TerminalSquareIcon,
} from "lucide-react"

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
      title: "Data Grid",
      url: "/data-grid",
      icon: TableIcon,
    },
    {
      title: "Admin",
      url: "/admin/users",
      icon: Settings2Icon,
      requiresAdmin: true,
      items: [
        {
          title: "Users",
          url: "/admin/users",
        },
      ],
    },
    {
      title: "Chat",
      url: "/chat",
      icon: MessageSquareIcon,
    },
    {
      title: "Organization",
      url: "/settings/organizations",
      icon: FrameIcon,
      items: [
        {
          title: "Overview",
          url: "/settings/organizations",
        },
      ],
    },
    {
      title: "Settings",
      url: "/settings/account",
      icon: BookOpenIcon,
      items: [
        {
          title: "Account",
          url: "/settings/account",
        },
        {
          title: "Security",
          url: "/settings/security",
        },
        {
          title: "Billing",
          url: "/settings/billing",
        },
      ],
    },
    {
      title: "Playground",
      url: "/playground",
      icon: TerminalSquareIcon,
    },
  ] satisfies AppNavItem[],

  projects: [
    {
      name: "Design Engineering",
      url: "#",
      icon: FrameIcon,
    },
    {
      name: "Sales & Marketing",
      url: "#",
      icon: PieChartIcon,
    },
    {
      name: "Travel",
      url: "#",
      icon: MapIcon,
    },
  ] satisfies AppProjectItem[],

  navSecondary: [
    {
      title: "Support",
      url: "#",
      icon: LifeBuoyIcon,
    },
    {
      title: "Feedback",
      url: "#",
      icon: SendIcon,
    },
  ] satisfies AppSecondaryItem[],
}

/**
 * Matches a navigation URL against the current Next.js pathname.
 */
export function matchesNavUrl(pathname: string, url: string): boolean {
  return (
    pathname === url ||
    (url !== "#" && url !== "/" && pathname.startsWith(url + "/")) ||
    (url === "/settings/organizations" && pathname.startsWith("/organization"))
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
