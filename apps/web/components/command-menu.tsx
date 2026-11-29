"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { ArrowRightIcon, CornerDownLeftIcon } from "lucide-react"

import { siteConfig } from "@/constants/config"
import { Button } from "@workspace/ui/components/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@workspace/ui/components/command"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog"
import { cn } from "@workspace/ui/lib/utils"

export function CommandMenu({
  className,
  ...props
}: React.ComponentProps<typeof Button>) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || e.key === "/") {
        if (
          (e.target instanceof HTMLElement && e.target.isContentEditable) ||
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLSelectElement
        ) {
          return
        }

        e.preventDefault()
        setOpen((open) => !open)
      }
    }

    document.addEventListener("keydown", down)
    return () => document.removeEventListener("keydown", down)
  }, [])

  const runCommand = React.useCallback((command: () => unknown) => {
    setOpen(false)
    command()
  }, [])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            className={cn(
              "relative h-8 w-full justify-start rounded-lg border-none bg-muted pl-3 text-foreground shadow-none transition-colors hover:bg-muted/50 md:w-48 lg:w-40 xl:w-64 dark:bg-card",
              className
            )}
            onClick={() => setOpen(true)}
            {...props}
          />
        }
      >
        <span className="hidden xl:inline-flex">Search documentation...</span>
        <span className="inline-flex xl:hidden">Search...</span>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="rounded-xl border-none bg-popover bg-clip-padding p-2 pb-11 shadow-2xl ring-4 ring-neutral-200/80 sm:max-w-xl dark:bg-neutral-900 dark:ring-neutral-800"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Search documentation...</DialogTitle>
          <DialogDescription>Search for a command to run...</DialogDescription>
        </DialogHeader>
        <Command className="rounded-none bg-transparent">
          <CommandInput placeholder="Search documentation..." />
          <CommandList className="no-scrollbar min-h-80 scroll-pt-2 scroll-pb-1.5 p-1">
            <CommandEmpty className="py-12 text-center text-sm text-muted-foreground">
              No results found.
            </CommandEmpty>
            <CommandGroup
              heading="Pages"
              className="p-0! **:[[cmdk-group-heading]]:p-2! **:[[cmdk-group-heading]]:text-xs! **:[[cmdk-group-heading]]:font-medium! **:[[cmdk-group-heading]]:text-muted-foreground!"
            >
              {siteConfig.navItems.map((navItem) => (
                <CommandItem
                  key={navItem.href}
                  value={navItem.label}
                  className="flex h-9 cursor-pointer items-center gap-2 rounded-md px-3 text-sm font-medium transition-colors aria-selected:bg-accent aria-selected:text-accent-foreground"
                  onSelect={() => {
                    runCommand(() => router.push(navItem.href))
                  }}
                >
                  <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground" />
                  <span>{navItem.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
        <div className="absolute inset-x-0 bottom-0 z-20 flex h-10 items-center gap-2 rounded-b-xl border-t border-t-neutral-100 bg-neutral-50 px-4 text-xs font-medium text-muted-foreground dark:border-t-neutral-800 dark:bg-neutral-950">
          <div className="flex items-center gap-2">
            <kbd className="pointer-events-none flex h-5 items-center justify-center gap-1 rounded border bg-background px-1.5 font-sans text-[0.7rem] font-medium text-muted-foreground select-none">
              <CornerDownLeftIcon className="size-3" />
            </kbd>
            <span>Go to Page</span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
