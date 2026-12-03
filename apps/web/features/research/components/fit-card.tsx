import type { ProductFitDto } from "@buywise/dtos/ai"
import type { FeedbackAction } from "@buywise/dtos/research"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { CheckIcon, ThumbsDownIcon, ThumbsUpIcon, XIcon } from "lucide-react"

import {
  EvidenceChip,
  type EvidenceChipData,
} from "@/features/evidence/components/evidence-chip"

export interface FitCardProps {
  readonly fit: ProductFitDto
  readonly productName?: string
  readonly evidenceById: ReadonlyMap<string, EvidenceChipData>
  readonly currentFeedback?: FeedbackAction
  readonly onFeedback?: (productId: string, action: FeedbackAction) => void
  readonly isSubmittingFeedback?: boolean
}

export function FitCard({
  fit,
  productName,
  evidenceById,
  currentFeedback,
  onFeedback,
  isSubmittingFeedback = false,
}: FitCardProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>{productName ?? `Option #${fit.rank}`}</CardTitle>
          <Badge variant="outline">Rank #{fit.rank}</Badge>
        </div>
        <CardDescription>
          Requirement fit and explicit trade-offs.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {fit.passed.length > 0 ? (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-positive">Passed</span>
            <ul className="flex flex-col gap-2">
              {fit.passed.map((item, idx) => (
                <li
                  key={`${fit.variantId}-pass-${idx}`}
                  className="flex flex-wrap items-center gap-2 text-sm"
                >
                  <CheckIcon
                    className="size-4 shrink-0 text-positive"
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                  {item.evidenceIds.map((id) => {
                    const ev = evidenceById.get(id)
                    return ev ? <EvidenceChip key={id} item={ev} /> : null
                  })}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {fit.tradeoffs.length > 0 ? (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-warning">Trade-offs</span>
            <ul className="flex flex-col gap-2">
              {fit.tradeoffs.map((item, idx) => (
                <li
                  key={`${fit.variantId}-tradeoff-${idx}`}
                  className="flex flex-wrap items-center gap-2 text-sm"
                >
                  <XIcon
                    className="size-4 shrink-0 text-warning"
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                  {item.evidenceIds.map((id) => {
                    const ev = evidenceById.get(id)
                    return ev ? <EvidenceChip key={id} item={ev} /> : null
                  })}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
      {onFeedback ? (
        <CardFooter className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={
              currentFeedback === "MORE_LIKE_THIS" ? "secondary" : "outline"
            }
            disabled={isSubmittingFeedback}
            onClick={() => onFeedback(fit.productId, "MORE_LIKE_THIS")}
          >
            <ThumbsUpIcon data-icon="inline-start" aria-hidden="true" />
            <span>More like this</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={
              currentFeedback === "NOT_INTERESTED" ? "secondary" : "outline"
            }
            disabled={isSubmittingFeedback}
            onClick={() => onFeedback(fit.productId, "NOT_INTERESTED")}
          >
            <ThumbsDownIcon data-icon="inline-start" aria-hidden="true" />
            <span>Not interested</span>
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  )
}
