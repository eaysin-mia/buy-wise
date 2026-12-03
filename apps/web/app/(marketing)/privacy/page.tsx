import type { Metadata } from "next"

import { siteConfig } from "@/constants/config"

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `Privacy Policy for ${siteConfig.name}.`,
}

export default function PrivacyPage() {
  return (
    <div className="container max-w-3xl py-12 md:py-16">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            Privacy Policy
          </h1>
          <p className="text-sm text-muted-foreground">
            How {siteConfig.name} handles your information.
          </p>
        </div>
        <div className="flex flex-col gap-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            {siteConfig.name} collects only the information needed to
            authenticate your account and provide the requested service.
          </p>
          <p>
            Authentication tokens and session data are handled securely and are
            not sold to third parties.
          </p>
          <p>
            You may update or delete your account information at any time from
            your account settings.
          </p>
        </div>
      </div>
    </div>
  )
}
