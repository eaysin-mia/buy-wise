"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { HistoryIcon, PlusIcon, SparklesIcon } from "lucide-react"

import {
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@workspace/ui/components/sidebar"
import { APP_ROUTES } from "@/constants/app-routes"
import { useResearchHistory } from "@/features/research/hooks/queries"

const RECENT_RESEARCH_LIMIT = 8

function truncateLabel(value: string, max = 36) {
  if (value.length <= max) return value
  return `${value.slice(0, max - 1).trimEnd()}…`
}

export function NavRecentResearch({
  renderLink,
}: {
  renderLink?: (url: string) => React.ReactElement
}) {
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()
  const historyQuery = useResearchHistory({ limit: RECENT_RESEARCH_LIMIT })
  const sessions = historyQuery.data?.items ?? []

  const closeMobile = React.useCallback(() => {
    if (isMobile) setOpenMobile(false)
  }, [isMobile, setOpenMobile])

  const linkRender = React.useCallback(
    (url: string) =>
      renderLink ? renderLink(url) : <Link href={url} onClick={closeMobile} />,
    [closeMobile, renderLink]
  )

  const isResearchActive = pathname === APP_ROUTES.RESEARCH

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Recent research</SidebarGroupLabel>
      <SidebarGroupAction
        aria-label="New research"
        title="New research"
        render={linkRender(APP_ROUTES.RESEARCH)}
      >
        <PlusIcon />
        <span className="sr-only">New research</span>
      </SidebarGroupAction>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            isActive={isResearchActive}
            tooltip="All research"
            render={linkRender(APP_ROUTES.RESEARCH)}
          >
            <SparklesIcon />
            <span>All research</span>
          </SidebarMenuButton>
        </SidebarMenuItem>

        {historyQuery.isLoading ? (
          <SidebarMenuItem className="group-data-[collapsible=icon]:hidden">
            <SidebarMenuButton disabled className="text-sidebar-foreground/70">
              <span>Loading...</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ) : null}

        {!historyQuery.isLoading && historyQuery.error ? (
          <SidebarMenuItem className="group-data-[collapsible=icon]:hidden">
            <SidebarMenuButton disabled className="text-sidebar-foreground/70">
              <span>Unable to load research</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ) : null}

        {!historyQuery.isLoading &&
        !historyQuery.error &&
        sessions.length === 0 ? (
          <SidebarMenuItem className="group-data-[collapsible=icon]:hidden">
            <SidebarMenuButton
              render={linkRender(APP_ROUTES.RESEARCH)}
              className="text-sidebar-foreground/70"
            >
              <span>Start new research</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ) : null}

        {sessions.map((session) => {
          const url = APP_ROUTES.RESEARCH_SESSION(session.id)
          const isActive = pathname === url || pathname.startsWith(`${url}/`)
          return (
            <SidebarMenuItem
              key={session.id}
              className="group-data-[collapsible=icon]:hidden"
            >
              <SidebarMenuButton
                isActive={isActive}
                tooltip={session.rawInput}
                render={linkRender(url)}
              >
                <HistoryIcon />
                <span>{truncateLabel(session.rawInput)}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )
        })}
      </SidebarMenu>
    </SidebarGroup>
  )
}
