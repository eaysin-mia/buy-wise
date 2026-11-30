import { redirect } from "next/navigation"

import { Admin } from "@workspace/ui/components/auth/admin/admin"
import { AppContent, AppHeader } from "@/app/(app)/_components/app-header"
import { isAdminRole } from "@/features/auth/rbac"
import {
  DEFAULT_AUTH_REDIRECT,
  requirePageSession,
} from "@/features/auth/session"

export default async function AdminUsersPage() {
  const session = await requirePageSession("/admin/users")

  if (!isAdminRole(session.user.role)) {
    redirect(DEFAULT_AUTH_REDIRECT)
  }

  return (
    <>
      <AppHeader title="Users" />
      <AppContent>
        <Admin view="users" />
      </AppContent>
    </>
  )
}
