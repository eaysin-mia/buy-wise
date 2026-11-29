import { type Metadata } from "next"
import Image from "next/image"
import Link from "next/link"

import { Announcement } from "@/components/announcement"
import {
  PageActions,
  PageHeader,
  PageHeaderDescription,
  PageHeaderHeading,
} from "@/components/page-header"
import { siteConfig } from "@/constants/config"
import { Button } from "@workspace/ui/components/button"

const title = "The Foundation for your Design System"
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
        <Announcement />
        <PageHeaderHeading className="max-w-4xl">{title}</PageHeaderHeading>
        <PageHeaderDescription>{description}</PageHeaderDescription>
        <PageActions>
          <Button
            render={<Link href="/docs/installation" />}
            nativeButton={false}
            className="h-[35px]"
          >
            Get Started
          </Button>
          <Button
            render={<Link href="/docs/components" />}
            nativeButton={false}
            variant="secondary"
          >
            View Components
          </Button>
        </PageActions>
      </PageHeader>
      <div className="container-wrapper flex-1 p-0">
        <div className="container overflow-hidden md:px-0 lg:max-w-none">
          <section className="-mx-4 w-[140vw] overflow-hidden md:hidden">
            <Image
              src="/images/full-light.png"
              width={2560}
              height={2764}
              alt="Dashboard"
              className="block h-auto w-full dark:hidden"
              priority
            />
            <Image
              src="/images/full-dark.png"
              width={2560}
              height={2764}
              alt="Dashboard"
              className="hidden h-auto w-full dark:block"
              priority
            />
          </section>
        </div>
      </div>
    </div>
  )
}
