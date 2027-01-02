import type { Metadata } from "next"

import { siteConfig } from "@/constants/config"
import { HomeResearchHero } from "@/features/research/components/home-research-hero"

export const metadata: Metadata = {
  title: {
    absolute: `${siteConfig.name} - Evidence-Backed Product Research`,
  },
  description: siteConfig.description,
}

export default function HomePage() {
  return (
    <div className="container flex flex-1 flex-col py-6 md:py-8">
      <HomeResearchHero />
    </div>
  )
}
