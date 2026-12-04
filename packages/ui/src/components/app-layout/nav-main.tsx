"use client"

import * as React from "react"
import { ChevronRightIcon } from "lucide-react"

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@workspace/ui/components/sidebar"

export interface NavMainItem {
  title: string
  url: string
  icon?: React.ReactNode
  isActive?: boolean
  items?: {
    title: string
    url: string
    isActive?: boolean
  }[]
}

function NavMainCollapsible({
  item,
  renderLink,
}: {
  item: NavMainItem
  renderLink?: (url: string) => React.ReactElement
}) {
  const [open, setOpen] = React.useState(Boolean(item.isActive))

  React.useEffect(() => {
    if (item.isActive) {
      setOpen(true)
    }
  }, [item.isActive])

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="group/collapsible"
      render={<SidebarMenuItem />}
    >
      <CollapsibleTrigger
        render={
          <SidebarMenuButton tooltip={item.title} isActive={item.isActive} />
        }
      >
        {item.icon}
        <span>{item.title}</span>
        <ChevronRightIcon className="ml-auto transition-transform duration-200 group-data-open/collapsible:rotate-90" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SidebarMenuSub>
          {item.items?.map((subItem) => (
            <SidebarMenuSubItem key={subItem.title}>
              <SidebarMenuSubButton
                isActive={subItem.isActive}
                render={
                  renderLink ? (
                    renderLink(subItem.url)
                  ) : (
                    <a href={subItem.url} />
                  )
                }
              >
                <span>{subItem.title}</span>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  )
}

export function NavMain({
  items,
  renderLink,
  label = "Platform",
  className,
  ...props
}: {
  items: NavMainItem[]
  renderLink?: (url: string) => React.ReactElement
  label?: string
} & React.ComponentPropsWithoutRef<typeof SidebarGroup>) {
  const { state, isMobile } = useSidebar()
  const isCollapsed = state === "collapsed" && !isMobile

  return (
    <SidebarGroup className={className} {...props}>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) => {
          if (item.items && item.items.length > 0) {
            if (isCollapsed) {
              return (
                <SidebarMenuItem key={`${item.title}-${item.url}`}>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <SidebarMenuButton
                          tooltip={item.title}
                          isActive={item.isActive}
                        />
                      }
                    >
                      {item.icon}
                      <span>{item.title}</span>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      side="right"
                      align="start"
                      sideOffset={8}
                    >
                      <DropdownMenuGroup>
                        <DropdownMenuLabel>{item.title}</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {item.items.map((subItem) => (
                          <DropdownMenuItem
                            key={subItem.title}
                            className={
                              subItem.isActive
                                ? "bg-accent font-medium text-accent-foreground"
                                : undefined
                            }
                            render={
                              renderLink ? (
                                renderLink(subItem.url)
                              ) : (
                                <a href={subItem.url} />
                              )
                            }
                          >
                            <span>{subItem.title}</span>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </SidebarMenuItem>
              )
            }

            return (
              <NavMainCollapsible
                key={`${item.title}-${item.url}`}
                item={item}
                renderLink={renderLink}
              />
            )
          }

          return (
            <SidebarMenuItem key={`${item.title}-${item.url}`}>
              <SidebarMenuButton
                tooltip={item.title}
                isActive={item.isActive}
                render={
                  renderLink ? renderLink(item.url) : <a href={item.url} />
                }
              >
                {item.icon}
                <span>{item.title}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )
        })}
      </SidebarMenu>
    </SidebarGroup>
  )
}
