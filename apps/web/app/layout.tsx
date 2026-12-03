import type { Metadata } from "next"

import "@workspace/ui/globals.css"
import "./typeset.css"
import { Providers } from "@/components/providers"
import { ThemeProvider } from "@/components/theme-provider"
import { siteConfig } from "@/constants/config"
import { env } from "@/lib/env"
import { fontVariables } from "@/lib/fonts"
import { cn } from "@workspace/ui/lib/utils"

export const metadata: Metadata = {
  title: {
    default: siteConfig.name,
    template: `%s - ${siteConfig.name}`,
  },
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  description: siteConfig.description,
  keywords: [
    "BuyWise",
    "product research",
    "price history",
    "review analysis",
    "product comparison",
  ],
  authors: [{ name: "BuyWise" }],
  creator: "BuyWise",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        fontVariables,
        "[--header-height:calc(var(--spacing)*14)] lg:[--header-height:calc(var(--spacing)*16)]"
      )}
    >
      <body
        className={cn(
          "bg-background font-sans tracking-tight text-foreground antialiased",
          "[--footer-height:calc(var(--spacing)*14)] xl:[--footer-height:calc(var(--spacing)*24)]"
        )}
      >
        <ThemeProvider>
          <Providers>{children}</Providers>
        </ThemeProvider>
      </body>
    </html>
  )
}
