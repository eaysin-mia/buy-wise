import type { ResolvedSpecDto, SpecDefinitionDto } from "@buywise/dtos/catalog"
import { Badge } from "@workspace/ui/components/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  DescriptionDetails,
  DescriptionItem,
  DescriptionList,
  DescriptionTerm,
} from "@workspace/ui/components/description-list"

import { SpecConflict } from "@/features/evidence/components/spec-conflict"
import { UnverifiedNote } from "@/components/unverified-note"

export interface SpecTableProps {
  readonly specs: readonly ResolvedSpecDto[]
  readonly definitions?: readonly SpecDefinitionDto[]
  readonly title?: string
}

const UPPERCASE_SPEC_TOKENS = new Set([
  "ram",
  "rom",
  "cpu",
  "gpu",
  "os",
  "ui",
  "usb",
  "nfc",
  "sim",
  "ip",
  "hd",
  "uhd",
  "oled",
  "amoled",
  "lcd",
  "led",
  "wifi",
  "gps",
  "hdr",
  "5g",
  "4g",
])

function formatSpecLabel(rawKey: string): string {
  return rawKey
    .split(/[_-]+/)
    .filter(Boolean)
    .map((token) => {
      const lower = token.toLowerCase()
      if (UPPERCASE_SPEC_TOKENS.has(lower)) {
        return lower.toUpperCase()
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1)
    })
    .join(" ")
}

export function SpecTable({
  specs,
  definitions = [],
  title = "Specifications",
}: SpecTableProps) {
  const defByKey = new Map(definitions.map((d) => [d.key, d]))

  if (specs.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent>
          <UnverifiedNote />
        </CardContent>
      </Card>
    )
  }

  const grouped = new Map<string, ResolvedSpecDto[]>()
  for (const spec of specs) {
    const group = defByKey.get(spec.key)?.group ?? "General"
    const existing = grouped.get(group) ?? []
    existing.push(spec)
    grouped.set(group, existing)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          Normalized values with conflict transparency.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {[...grouped.entries()].map(([groupName, groupSpecs]) => (
          <section key={groupName} className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-foreground">
              {groupName}
            </h3>
            <DescriptionList>
              {groupSpecs.map((spec) => {
                const label =
                  defByKey.get(spec.key)?.label ?? formatSpecLabel(spec.key)
                return (
                  <DescriptionItem key={spec.key}>
                    <DescriptionTerm className="flex flex-wrap items-center gap-1.5">
                      <span>{label}</span>
                      {spec.status === "SINGLE_SOURCE" ? (
                        <Badge variant="outline">Single source</Badge>
                      ) : null}
                    </DescriptionTerm>
                    <DescriptionDetails className="flex flex-col gap-2">
                      <span>{spec.display || <UnverifiedNote />}</span>
                      <SpecConflict spec={spec} label={label} />
                    </DescriptionDetails>
                  </DescriptionItem>
                )
              })}
            </DescriptionList>
          </section>
        ))}
      </CardContent>
    </Card>
  )
}
