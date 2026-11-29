"use client"

import { useAuthPlugin } from "@better-auth-ui/react"
import { useEffect, useState } from "react"

import { Card, CardContent } from "@workspace/ui/components/card"
import { ThemeSelector } from "@workspace/ui/components/theme-selector"
import { themePluginBase } from "@workspace/ui/lib/auth/theme-plugin-base"
import { cn } from "cn"

export type AppearanceProps = {
  className?: string
}

/**
 * Renders a theme selector card with visual theme previews.
 *
 * Displays a card containing radio buttons for selecting between system, light,
 * and dark themes. Each option shows a visual preview of the theme.
 *
 * @param className - Optional additional CSS class names for the card container.
 * @returns A JSX element containing the theme selector card.
 */
export function Appearance({ className }: AppearanceProps) {
  const { useTheme, localization } = useAuthPlugin(themePluginBase)
  const { theme, setTheme, themes = [] } = useTheme()

  const [isMounted, setIsMounted] = useState(false)
  useEffect(() => {
    setIsMounted(true)
  }, [])

  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold">{localization.appearance}</h2>

      <Card className={cn(className)}>
        <CardContent>
          <ThemeSelector
            value={isMounted ? theme : ""}
            onValueChange={setTheme}
            themes={themes}
            disabled={!isMounted || !theme}
            label={localization.theme}
            labels={{
              system: localization.system,
              light: localization.light,
              dark: localization.dark,
            }}
          />
        </CardContent>
      </Card>
    </div>
  )
}
