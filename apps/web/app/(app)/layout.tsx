import { cookies } from "next/headers"
import { AppSidebar } from "@/components/layout/app-sidebar"
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav"
import { isAdminRole } from "@/features/auth/rbac"
import { getCurrentSession } from "@/features/auth/session"
import { SidebarInset, SidebarProvider } from "@workspace/ui/components/sidebar"

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [cookieStore, session] = await Promise.all([
    cookies(),
    getCurrentSession(),
  ])
  const sidebarCookie = cookieStore.get("sidebar_state")?.value
  const defaultOpen =
    sidebarCookie === undefined ? true : sidebarCookie === "true"
  const isAdmin = isAdminRole(session?.user.role)

  return (
    <SidebarProvider
      defaultOpen={defaultOpen}
      className="h-svh overflow-hidden"
    >
      <AppSidebar isAdmin={isAdmin} />
      <SidebarInset className="h-svh overflow-y-auto pb-20 md:h-[calc(100svh-1rem)] md:max-h-[calc(100svh-1rem)] md:pb-0 md:peer-data-[variant=inset]:overflow-y-auto">
        {children}
      </SidebarInset>
      <MobileBottomNav isAdmin={isAdmin} />
    </SidebarProvider>
  )
}
