import { AppContent, AppHeader } from "@/app/(app)/_components/app-header"
import { requirePageSession } from "@/infra/auth/session"
import { DataGridView } from "@/components/data-grid-view"

export default async function DataGridPage() {
  await requirePageSession("/data-grid")

  return (
    <>
      <AppHeader title="Data Grid" />
      <AppContent>
        <DataGridView />
      </AppContent>
    </>
  )
}
