"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { MoreHorizontalIcon } from "lucide-react"

import { NavMain } from "@workspace/ui/components/app-layout/nav-main"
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
  getAppNavigationItems,
  getMobileDockItems,
  isMoreNavActive,
  matchesNavUrl,
} from "@/constants/navigation"
import { NavRecentResearch } from "@/components/layout/nav-recent-research"

export function MobileBottomNav({ isAdmin = false }: { isAdmin?: boolean }) {
  const pathname = usePathname()
  const isMobile = useIsMobile()
  const [moreOpen, setMoreOpen] = React.useState(false)

  const closeDrawer = React.useCallback(() => {
    setMoreOpen(false)
  }, [])

  React.useEffect(() => {
    closeDrawer()
  }, [pathname, closeDrawer])

  React.useEffect(() => {
    if (!isMobile) {
      closeDrawer()
    }
  }, [isMobile, closeDrawer])

  const dockItems = React.useMemo(
    () => getMobileDockItems(pathname, { isAdmin }),
    [pathname, isAdmin]
  )

  const { library, admin, settings } = React.useMemo(
    () => getAppNavigationItems(pathname, { isAdmin }),
    [pathname, isAdmin]
  )

  const isMoreActive = React.useMemo(
    () => isMoreNavActive(pathname, { isAdmin }),
    [pathname, isAdmin]
  )

  const renderDrawerLink = React.useCallback(
    (url: string) => <Link href={url} onClick={closeDrawer} />,
    [closeDrawer]
  )

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-1 border-t border-border bg-background/95 px-3 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur supports-backdrop-filter:bg-background/80 md:hidden"
    >
      <UserButton
        size="pill"
        variant="outline"
        side="top"
        align="start"
        sideOffset={8}
        className="extend-touch-target max-w-[48vw]"
      />

      <div className="flex shrink-0 items-center gap-1">
        {dockItems.map((item) => {
          const isActive = item.isActive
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
              {Icon}
            </Link>
          )
        })}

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
              <NavRecentResearch renderLink={renderDrawerLink} />
              <NavMain
                items={library}
                renderLink={renderDrawerLink}
                label="Library"
              />
              {admin.length > 0 ? (
                <NavMain
                  items={admin}
                  renderLink={renderDrawerLink}
                  label="Admin"
                />
              ) : null}
              <Separator className="my-1 bg-sidebar-border" />
              <NavMain
                items={settings}
                renderLink={renderDrawerLink}
                label="Settings"
              />
            </div>
          </DrawerContent>
        </Drawer>
      </div>
    </nav>
  )
}
