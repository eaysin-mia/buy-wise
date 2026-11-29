"use client"

import {
  UserButton,
  type UserButtonProps,
} from "@workspace/ui/components/auth/user/user-button"
import {
  SidebarMenu,
  SidebarMenuItem,
  useSidebar,
} from "@workspace/ui/components/sidebar"
import { cn } from "cn"

export function NavUser({ className, ...props }: Partial<UserButtonProps>) {
  const { isMobile, state } = useSidebar()
  const isCollapsed = state === "collapsed" && !isMobile

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <UserButton
          size={isCollapsed ? "icon" : "default"}
          side={isMobile ? "bottom" : "right"}
          align={isCollapsed ? "center" : "start"}
          sideOffset={8}
          className={cn(
            "w-full cursor-pointer transition-colors",
            isCollapsed
              ? "mx-auto flex size-8 items-center justify-center rounded-full p-0"
              : "justify-start gap-2 rounded-lg px-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[state=open]:bg-sidebar-accent",
            className
          )}
          {...props}
        />
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
