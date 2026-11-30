import { redirect } from "next/navigation"

import { APP_ROUTES } from "@/constants/app-routes"

export default function AdminIndexPage() {
  redirect(APP_ROUTES.ADMIN_USERS)
}
