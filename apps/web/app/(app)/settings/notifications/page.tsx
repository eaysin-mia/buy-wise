import type { Metadata } from "next"

import { AppContent, AppHeader } from "@/components/layout/app-header"
import { NotificationsClient } from "@/features/alerts/components/notifications-client"

export const metadata: Metadata = {
  title: "Notifications",
}

export default function NotificationsPage() {
  return (
    <>
      <AppHeader title="Notifications" />
      <AppContent className="flex flex-1 flex-col gap-6">
        <NotificationsClient />
      </AppContent>
    </>
  )
}
