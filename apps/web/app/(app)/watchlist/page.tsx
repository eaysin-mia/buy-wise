import type { Metadata } from "next"

import { AppContent, AppHeader } from "@/components/layout/app-header"
import { WatchlistClient } from "@/features/me/components/watchlist-client"

export const metadata: Metadata = {
  title: "Watchlist",
}

export default function WatchlistPage() {
  return (
    <>
      <AppHeader title="Watchlist" />
      <AppContent className="flex flex-1 flex-col gap-6">
        <WatchlistClient />
      </AppContent>
    </>
  )
}
