import type { Metadata } from "next"

import { AppContent, AppHeader } from "@/components/layout/app-header"
import { PreferenceForm } from "@/features/me/components/preference-form"

export const metadata: Metadata = {
  title: "Preferences",
}

export default function PreferencesPage() {
  return (
    <>
      <AppHeader title="Buying Preferences" />
      <AppContent className="flex flex-1 flex-col gap-6">
        <PreferenceForm />
      </AppContent>
    </>
  )
}
