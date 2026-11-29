import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"

import { ModeSwitcher } from "@/components/mode-switcher"
import { siteConfig } from "@/constants/config"
import { Button } from "@workspace/ui/components/button"

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="relative flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-50 w-full bg-background">
        <div className="container-wrapper px-6 3xl:fixed:px-0">
          <div className="flex h-(--header-height) items-center 3xl:fixed:container">
            <Button
              variant="ghost"
              size="sm"
              nativeButton={false}
              render={<Link href="/" />}
              className="h-8 gap-2 px-2.5 text-sm! font-medium"
            >
              <ArrowLeftIcon className="size-4" />
              <span>{siteConfig.name}</span>
            </Button>
            <div className="ml-auto flex items-center gap-2">
              <ModeSwitcher />
            </div>
          </div>
        </div>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center">
        {children}
      </main>
    </div>
  )
}
