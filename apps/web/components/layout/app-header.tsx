import * as React from "react"
import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"

import { buttonVariants } from "@workspace/ui/components/button"
import { SidebarTrigger } from "@workspace/ui/components/sidebar"
import { cn } from "@workspace/ui/lib/utils"

export interface AppHeaderProps extends Omit<
  React.ComponentProps<"header">,
  "title"
> {
  /**
   * Title area: Can be a plain string ("Settings", "Users")
   * or a custom component (e.g. <ThreadSwitcher /> for chat)
   */
  title?: React.ReactNode

  /**
   * Optional badge or status text next to the title (e.g. counts, active status)
   */
  badge?: React.ReactNode

  /**
   * Optional back button href for subpages/detail views
   */
  backHref?: string

  /**
   * Right-side actions slot (action buttons, menu triggers, etc.)
   */
  actions?: React.ReactNode

  /**
   * Optional secondary row below the header (e.g. tabs, filter bar)
   */
  bottom?: React.ReactNode
}

export function AppHeader({
  title,
  badge,
  backHref,
  actions,
  bottom,
  className,
  children,
  ...props
}: AppHeaderProps) {
  return (
    <header
      className={cn(
        "sticky top-0 z-10 flex h-12 shrink-0 items-center justify-between gap-3 bg-background px-4 transition-[width,height] ease-linear sm:px-6",
        className
      )}
      {...props}
    >
      {/* Left Cluster: SidebarTrigger + Back (if any) + Title/Custom Header */}
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <SidebarTrigger className="-ml-1 hidden size-8 shrink-0 text-muted-foreground hover:text-foreground md:inline-flex" />

        {backHref && (
          <Link
            href={backHref}
            aria-label="Go back"
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              "size-8 shrink-0 text-muted-foreground hover:text-foreground"
            )}
          >
            <ArrowLeftIcon className="size-4" />
          </Link>
        )}

        {typeof title === "string" ? (
          <h1
            className="truncate text-lg font-semibold tracking-tight text-foreground sm:text-base"
            title={title}
          >
            {title}
          </h1>
        ) : (
          title
        )}

        {badge && <div className="shrink-0">{badge}</div>}

        {children}
      </div>

      {/* Right Cluster: Actions (strictly shrink-0, centered touch targets) */}
      {actions && (
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {actions}
        </div>
      )}

      {/* Optional bottom row (e.g. tabs, filters) rendered if provided */}
      {bottom && (
        <div className="w-full border-t border-border/40 px-4 sm:px-6">
          {bottom}
        </div>
      )}
    </header>
  )
}

export function AppContent({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("flex-1 px-4 pt-2 pb-4 sm:px-6 lg:pt-3 lg:pb-6", className)}
      {...props}
    />
  )
}
