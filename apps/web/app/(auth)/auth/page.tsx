import { redirect } from "next/navigation"
import { viewPaths } from "@better-auth-ui/core"

import { redirectIfAuthenticated } from "@/infra/auth/session"

export default async function AuthIndexPage() {
  await redirectIfAuthenticated()

  redirect(`/auth/${viewPaths.auth.signIn}`)
}
