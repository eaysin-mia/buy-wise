import type { Metadata } from "next"

import { siteConfig } from "@/constants/config"

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `Terms of Service for ${siteConfig.name}.`,
}

export default function TermsPage() {
  return (
    <div className="container max-w-3xl py-12 md:py-16">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            Terms of Service
          </h1>
          <p className="text-sm text-muted-foreground">
            Please review these terms before using {siteConfig.name}.
          </p>
        </div>
        <div className="flex flex-col gap-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            By accessing or creating an account on {siteConfig.name}, you agree
            to comply with applicable laws and use the service responsibly.
          </p>
          <p>
            You are responsible for maintaining the security of your account
            credentials and any activity that occurs under your account.
          </p>
          <p>
            We may update these terms from time to time. Continued use of{" "}
            {siteConfig.name} after updates constitutes acceptance of the
            revised terms.
          </p>
        </div>
      </div>
    </div>
  )
}
