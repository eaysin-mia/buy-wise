"use client"

import { Badge } from "@workspace/ui/components/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"

import {
  EvidenceChip,
  type EvidenceChipData,
} from "@/features/evidence/components/evidence-chip"

export type IssueConfidence = "LOW" | "MEDIUM" | "HIGH"

export interface IssueCardProps {
  readonly title: string
  readonly reportCount: number
  readonly prevalencePercent?: number
  readonly confidence: IssueConfidence
  readonly evidence?: readonly EvidenceChipData[]
}

export function IssueCard({
  title,
  reportCount,
  prevalencePercent,
  confidence,
  evidence = [],
}: IssueCardProps) {
  const confidenceLabel =
    confidence === "LOW"
      ? "Isolated reports"
      : confidence === "MEDIUM"
        ? "Moderate reports"
        : "Frequent reports"

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={confidence === "HIGH" ? "destructive" : "outline"}>
            {confidenceLabel}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {reportCount} {reportCount === 1 ? "report" : "reports"}
            {prevalencePercent !== undefined
              ? ` (${prevalencePercent.toFixed(0)}%)`
              : ""}
          </span>
        </div>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          Observed across verified customer and community feedback.
        </CardDescription>
      </CardHeader>
      {evidence.length > 0 ? (
        <CardContent className="flex flex-wrap gap-1.5">
          {evidence.slice(0, 5).map((item) => (
            <EvidenceChip key={item.id} item={item} />
          ))}
        </CardContent>
      ) : null}
    </Card>
  )
}
