"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { LaptopIcon, MoonIcon, SearchIcon, SunIcon } from "lucide-react"

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@workspace/ui/components/command"
import { Kbd } from "@workspace/ui/components/kbd"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@workspace/ui/components/sidebar"

export interface SidebarSearchItem {
  title: string
  url: string
  icon?: React.ReactNode
  keywords?: string[]
}

export interface SidebarSearchGroup {
  heading: string
  items: SidebarSearchItem[]
}

interface AppSidebarSearchProps {
  groups: SidebarSearchGroup[]
}

export function AppSidebarSearch({ groups }: AppSidebarSearchProps) {
  const router = useRouter()
  const { setTheme } = useTheme()
  const { isMobile, setOpenMobile } = useSidebar()
  const [open, setOpen] = React.useState(false)

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((prev) => !prev)
      }
    }

    document.addEventListener("keydown", down)
    return () => document.removeEventListener("keydown", down)
  }, [])

  const runCommand = React.useCallback((command: () => void) => {
    setOpen(false)
    command()
  }, [])

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            variant="outline"
            tooltip="Search (⌘K)"
            onClick={() => setOpen(true)}
            aria-label="Search"
          >
            <SearchIcon className="text-muted-foreground" />
            <span className="text-muted-foreground">Search...</span>
            <Kbd className="ml-auto group-data-[collapsible=icon]:hidden">
              ⌘K
            </Kbd>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search"
        description="Search pages, projects, and actions..."
        showOverlay={false}
        className="top-20 translate-y-0 shadow-2xl sm:max-w-xl"
      >
        <Command>
          <CommandInput placeholder="Type a command or search..." />
          <CommandList className="max-h-96 min-h-80">
            <CommandEmpty>No results found.</CommandEmpty>
            {groups.map((group, index) => (
              <React.Fragment key={group.heading}>
                {index > 0 && <CommandSeparator />}
                <CommandGroup heading={group.heading}>
                  {group.items.map((item) => (
                    <CommandItem
                      key={`${group.heading}-${item.title}-${item.url}`}
                      value={[item.title, ...(item.keywords ?? [])].join(" ")}
                      onSelect={() => {
                        runCommand(() => {
                          if (isMobile) {
                            setOpenMobile(false)
                          }
                          router.push(item.url)
                        })
                      }}
                    >
                      {item.icon}
                      <span>{item.title}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </React.Fragment>
            ))}
            <CommandSeparator />
            <CommandGroup heading="Theme">
              <CommandItem
                value="Light Mode Theme"
                onSelect={() => runCommand(() => setTheme("light"))}
              >
                <SunIcon />
                <span>Light</span>
                <CommandShortcut>Theme</CommandShortcut>
              </CommandItem>
              <CommandItem
                value="Dark Mode Theme"
                onSelect={() => runCommand(() => setTheme("dark"))}
              >
                <MoonIcon />
                <span>Dark</span>
                <CommandShortcut>Theme</CommandShortcut>
              </CommandItem>
              <CommandItem
                value="System Theme"
                onSelect={() => runCommand(() => setTheme("system"))}
              >
                <LaptopIcon />
                <span>System</span>
                <CommandShortcut>Theme</CommandShortcut>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  )
}
