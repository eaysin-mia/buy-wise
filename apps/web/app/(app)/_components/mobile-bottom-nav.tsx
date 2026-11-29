"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { MoreHorizontalIcon } from "lucide-react"

import { NavMain } from "@workspace/ui/components/app-layout/nav-main"
import { NavProjects } from "@workspace/ui/components/app-layout/nav-projects"
import { NavSecondary } from "@workspace/ui/components/app-layout/nav-secondary"
import { UserButton } from "@workspace/ui/components/auth/user/user-button"
import { Button, buttonVariants } from "@workspace/ui/components/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@workspace/ui/components/drawer"
import { Separator } from "@workspace/ui/components/separator"
import { useIsMobile } from "@workspace/ui/hooks/use-mobile"
import { cn } from "@workspace/ui/lib/utils"
import {
  appNavigation,
  getAppNavigationItems,
  matchesNavUrl,
} from "@/constants/navigation"

export function MobileBottomNav() {
  const pathname = usePathname()
  const isMobile = useIsMobile()
  const [moreOpen, setMoreOpen] = React.useState(false)

  const closeDrawer = React.useCallback(() => {
    setMoreOpen(false)
  }, [])

  // Close drawer on browser back/forward navigation
  React.useEffect(() => {
    closeDrawer()
  }, [pathname, closeDrawer])

  // Close mobile drawer if viewport resizes to desktop
  React.useEffect(() => {
    if (!isMobile) {
      closeDrawer()
    }
  }, [isMobile, closeDrawer])

  const dockItems = React.useMemo(
    () => appNavigation.navMain.filter((item) => !item.items?.length),
    []
  )

  const { navMain, projects, navSecondary } = React.useMemo(
    () => getAppNavigationItems(pathname),
    [pathname]
  )

  const isMoreActive = React.useMemo(() => {
    const inNested = appNavigation.navMain.some(
      (item) =>
        item.items?.length &&
        (matchesNavUrl(pathname, item.url) ||
          item.items.some((sub) => matchesNavUrl(pathname, sub.url)))
    )
    const inProjects = appNavigation.projects.some((p) =>
      matchesNavUrl(pathname, p.url)
    )
    const inSecondary = appNavigation.navSecondary.some((s) =>
      matchesNavUrl(pathname, s.url)
    )
    return inNested || inProjects || inSecondary
  }, [pathname])

  const renderDrawerLink = React.useCallback(
    (url: string) => <Link href={url} onClick={closeDrawer} />,
    [closeDrawer]
  )

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-1 border-t border-border bg-background/95 px-3 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur supports-backdrop-filter:bg-background/80 md:hidden"
    >
      {/* Left: Compact pill UserButton (avatar + @username/name) opening upward */}
      <UserButton
        size="pill"
        variant="outline"
        side="top"
        align="start"
        sideOffset={8}
        className="extend-touch-target max-w-[48vw]"
      />

      {/* Right cluster: Primary 1-tap route icons + More drawer */}
      <div className="flex shrink-0 items-center gap-1">
        {dockItems.map((item) => {
          const isActive = matchesNavUrl(pathname, item.url)
          const Icon = item.icon
          return (
            <Link
              key={item.title}
              href={item.url}
              aria-label={item.title}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                buttonVariants({
                  variant: isActive ? "secondary" : "ghost",
                  size: "icon",
                }),
                "extend-touch-target size-10 shrink-0",
                isActive && "text-foreground"
              )}
            >
              <Icon />
            </Link>
          )
        })}

        {/* More button opening bottom Drawer reusing NavMain, NavProjects, and NavSecondary */}
        <Drawer
          open={moreOpen}
          onOpenChange={setMoreOpen}
          showSwipeHandle
          swipeDirection="down"
        >
          <DrawerTrigger
            render={
              <Button
                variant={isMoreActive ? "secondary" : "ghost"}
                size="icon"
                aria-label="More navigation"
                className="extend-touch-target size-10 shrink-0"
              />
            }
          >
            <MoreHorizontalIcon />
          </DrawerTrigger>

          <DrawerContent className="max-h-[80dvh] bg-sidebar text-sidebar-foreground">
            <DrawerHeader className="text-left">
              <DrawerTitle>Menu</DrawerTitle>
              <DrawerDescription className="sr-only">
                Application navigation and secondary links
              </DrawerDescription>
            </DrawerHeader>

            <div className="flex flex-1 flex-col gap-1 overflow-y-auto overscroll-contain px-2 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <NavMain items={navMain} renderLink={renderDrawerLink} />
              <NavProjects projects={projects} renderLink={renderDrawerLink} />
              <Separator className="my-1 bg-sidebar-border" />
              <NavSecondary
                items={navSecondary}
                renderLink={renderDrawerLink}
              />
            </div>
          </DrawerContent>
        </Drawer>
      </div>
    </nav>
  )
}
