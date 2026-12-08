import * as React from "react"
import { cn } from "cn"

export interface DescriptionListProps extends React.ComponentProps<"dl"> {
  divided?: boolean
}

function DescriptionList({
  divided = true,
  className,
  ...props
}: DescriptionListProps) {
  return (
    <dl
      data-slot="description-list"
      className={cn(
        "flex flex-col text-sm",
        divided && "divide-y divide-border/60",
        className
      )}
      {...props}
    />
  )
}

export interface DescriptionItemProps extends React.ComponentProps<"div"> {
  orientation?: "horizontal" | "vertical"
}

function DescriptionItem({
  orientation = "horizontal",
  className,
  ...props
}: DescriptionItemProps) {
  return (
    <div
      data-slot="description-item"
      data-orientation={orientation}
      className={cn(
        "py-3 first:pt-0 last:pb-0",
        orientation === "horizontal"
          ? "grid grid-cols-1 gap-1 sm:grid-cols-[minmax(140px,1fr)_2fr] sm:items-baseline sm:gap-4"
          : "flex flex-col gap-1",
        className
      )}
      {...props}
    />
  )
}

function DescriptionTerm({ className, ...props }: React.ComponentProps<"dt">) {
  return (
    <dt
      data-slot="description-term"
      className={cn(
        "min-w-0 font-medium wrap-break-word text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

function DescriptionDetails({
  className,
  ...props
}: React.ComponentProps<"dd">) {
  return (
    <dd
      data-slot="description-details"
      className={cn("min-w-0 text-foreground", className)}
      {...props}
    />
  )
}

export { DescriptionList, DescriptionItem, DescriptionTerm, DescriptionDetails }
