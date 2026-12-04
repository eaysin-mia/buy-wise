"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { GalleryVerticalEndIcon } from "lucide-react"

import { NavMain } from "@workspace/ui/components/app-layout/nav-main"
import { NavUser } from "@workspace/ui/components/app-layout/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@workspace/ui/components/sidebar"
import { getAppNavigationItems } from "@/constants/navigation"
import { NavRecentResearch } from "@/components/layout/nav-recent-research"

export function AppSidebar({
  isAdmin = false,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  isAdmin?: boolean
}) {
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()

  // Compute active state synchronously during SSR & client render - zero flicker
  const { navMain, library, admin, settings } = React.useMemo(
    () => getAppNavigationItems(pathname, { isAdmin }),
    [pathname, isAdmin]
  )

  const renderLink = React.useCallback(
    (url: string) => (
      <Link
        href={url}
        onClick={() => {
          if (isMobile) {
            setOpenMobile(false)
          }
        }}
      />
    ),
    [isMobile, setOpenMobile]
  )

  return (
    <Sidebar variant="inset" collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/" />}>
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <GalleryVerticalEndIcon className="size-4" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">BuyWise</span>
                <span className="truncate text-xs">Product Research</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navMain} renderLink={renderLink} label="Research" />
        <NavRecentResearch renderLink={renderLink} />
        <NavMain items={library} renderLink={renderLink} label="Library" />
        {admin.length > 0 ? (
          <NavMain items={admin} renderLink={renderLink} label="Admin" />
        ) : null}
        <NavMain
          items={settings}
          renderLink={renderLink}
          label="Settings"
          className="mt-auto"
        />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
