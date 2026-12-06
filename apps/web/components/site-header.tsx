import Link from "next/link"
import { GalleryVerticalEndIcon } from "lucide-react"

import { APP_ROUTES } from "@/constants/app-routes"
import { siteConfig } from "@/constants/config"
import { HeaderUser } from "@/components/header-user"
import { MainNav } from "@/components/main-nav"
import { MobileNav } from "@/components/mobile-nav"
import { ModeSwitcher } from "@/components/mode-switcher"

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 w-full bg-background">
      <div className="container-wrapper px-6 group-has-data-[slot=designer]/layout:max-w-none 3xl:fixed:px-0">
        <div className="flex h-(--header-height) items-center gap-4 group-has-data-[slot=designer]/layout:fixed:max-w-none 3xl:fixed:container">
          <MobileNav
            items={siteConfig.navItems}
            className="flex lg:hidden"
          />
          <Link
            href={APP_ROUTES.HOME}
            className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground"
          >
            <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <GalleryVerticalEndIcon className="size-4" aria-hidden="true" />
            </span>
            <span>{siteConfig.name}</span>
          </Link>
          <MainNav items={siteConfig.navItems} className="hidden lg:flex" />
          <div className="ml-auto flex items-center gap-2 md:flex-1 md:justify-end">
            <ModeSwitcher />
            <HeaderUser />
          </div>
        </div>
      </div>
    </header>
  )
}
