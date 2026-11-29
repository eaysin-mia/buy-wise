import { redirect } from "next/navigation"

export default async function OrganizationSlugIndexPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  redirect(`/organization/${slug}/settings`)
}
