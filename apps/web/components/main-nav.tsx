"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"

export function MainNav({
  items,
  className,
  ...props
}: React.ComponentProps<"nav"> & {
  items: { href: string; label: string }[]
}) {
  const pathname = usePathname()

  return (
    <nav className={cn("items-center gap-0.5", className)} {...props}>
      {items.map((item) => (
        <Button
          key={item.href}
          variant="ghost"
          render={<Link href={item.href} />}
          nativeButton={false}
          size="sm"
          className="h-8 px-2.5 text-sm! font-medium"
        >
          <span
            data-active={pathname === item.href}
            className="relative items-center text-sm font-medium"
          >
            {item.label}
          </span>
        </Button>
      ))}
    </nav>
  )
}
