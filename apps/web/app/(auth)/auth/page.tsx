import { redirect } from "next/navigation"

import { APP_ROUTES } from "@/constants/app-routes"
import { redirectIfAuthenticated } from "@/features/auth/session"

export default async function AuthIndexPage() {
  await redirectIfAuthenticated()

  redirect(APP_ROUTES.SIGN_IN)
}
