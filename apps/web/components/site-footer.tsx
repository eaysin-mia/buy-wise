import Link from "next/link"

import { APP_ROUTES } from "@/constants/app-routes"
import { siteConfig } from "@/constants/config"

export function SiteFooter() {
  return (
    <footer className="border-t bg-background">
      <div className="container flex h-(--footer-height) items-center justify-between gap-4 text-xs text-muted-foreground sm:text-sm">
        <span>{siteConfig.name} — Evidence-backed product research.</span>
        <div className="flex items-center gap-4">
          <Link href={APP_ROUTES.TERMS} className="hover:underline">
            Terms
          </Link>
          <Link href={APP_ROUTES.PRIVACY} className="hover:underline">
            Privacy
          </Link>
        </div>
      </div>
    </footer>
  )
}
