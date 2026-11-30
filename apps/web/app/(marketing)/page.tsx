import { type Metadata } from "next"
import Link from "next/link"

import {
  PageActions,
  PageHeader,
  PageHeaderDescription,
  PageHeaderHeading,
} from "@/components/page-header"
import { APP_ROUTES } from "@/constants/app-routes"
import { siteConfig } from "@/constants/config"
import { Button } from "@workspace/ui/components/button"

const title = "Evidence-Backed Product Research"
const metadataTitle = `${siteConfig.name} - ${title}`
const description = siteConfig.description

export const metadata: Metadata = {
  title: {
    absolute: metadataTitle,
  },
  description,
}

export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col">
      <PageHeader className="md:**:[.container]:pb-8 lg:**:[.container]:pb-12">
        <PageHeaderHeading className="max-w-4xl">{title}</PageHeaderHeading>
        <PageHeaderDescription>{description}</PageHeaderDescription>
        <PageActions>
          <Button
            render={<Link href={APP_ROUTES.RESEARCH} />}
            nativeButton={false}
            className="h-[35px]"
          >
            Start Research
          </Button>
          <Button
            render={<Link href={APP_ROUTES.COMPARE} />}
            nativeButton={false}
            variant="secondary"
          >
            Compare Products
          </Button>
        </PageActions>
      </PageHeader>
    </div>
  )
}
