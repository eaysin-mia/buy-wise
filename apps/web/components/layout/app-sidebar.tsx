"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { GalleryVerticalEndIcon } from "lucide-react"

import { NavMain } from "@workspace/ui/components/app-layout/nav-main"
import { NavProjects } from "@workspace/ui/components/app-layout/nav-projects"
import { NavSecondary } from "@workspace/ui/components/app-layout/nav-secondary"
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

export function AppSidebar({
  isAdmin = false,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  isAdmin?: boolean
}) {
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()

  // Compute active state synchronously during SSR & client render - zero flicker
  const { navMain, projects, navSecondary } = React.useMemo(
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
        <NavMain items={navMain} renderLink={renderLink} />
        <NavProjects projects={projects} renderLink={renderLink} />
        <NavSecondary
          items={navSecondary}
          renderLink={renderLink}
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
