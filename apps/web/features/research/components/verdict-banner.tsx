import type { ComponentProps } from "react"
import type { ReportVerdict } from "@buywise/dtos/research"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import {
  CheckCircle2Icon,
  ClockIcon,
  HelpCircleIcon,
  SplitIcon,
} from "lucide-react"

import { MESSAGES } from "@/constants/messages"

type AlertVariant = NonNullable<ComponentProps<typeof Alert>["variant"]>

const VERDICT_DESCRIPTION: Record<ReportVerdict, string> = {
  BUY_NOW:
    "Verified pricing and evidence support buying now; check trade-offs below.",
  WAIT: "Current prices or upcoming refreshes suggest waiting may yield better value.",
  DEPENDS:
    "The right choice depends on your specific setup or usage priority below.",
  CONSIDER_ALTERNATIVES:
    "Comparable alternatives may fit your requirements better.",
  INSUFFICIENT_DATA:
    "Not enough verified evidence or pricing history yet for a strong call.",
}

const VERDICT_VARIANT: Record<ReportVerdict, AlertVariant> = {
  BUY_NOW: "success",
  WAIT: "warning",
  DEPENDS: "info",
  CONSIDER_ALTERNATIVES: "info",
  INSUFFICIENT_DATA: "default",
}

function VerdictIcon({ verdict }: { readonly verdict: ReportVerdict }) {
  switch (verdict) {
    case "BUY_NOW":
      return <CheckCircle2Icon aria-hidden="true" />
    case "WAIT":
      return <ClockIcon aria-hidden="true" />
    case "DEPENDS":
    case "CONSIDER_ALTERNATIVES":
      return <SplitIcon aria-hidden="true" />
    case "INSUFFICIENT_DATA":
      return <HelpCircleIcon aria-hidden="true" />
  }
}

export interface VerdictBannerProps {
  readonly verdict: ReportVerdict
  readonly conditionText?: string
  readonly className?: string
}

export function VerdictBanner({
  verdict,
  conditionText,
  className,
}: VerdictBannerProps) {
  return (
    <Alert variant={VERDICT_VARIANT[verdict]} className={className}>
      <VerdictIcon verdict={verdict} />
      <AlertTitle>{MESSAGES.verdict[verdict]}</AlertTitle>
      <AlertDescription>
        {(verdict === "DEPENDS" || verdict === "CONSIDER_ALTERNATIVES") &&
          conditionText
          ? conditionText
          : VERDICT_DESCRIPTION[verdict]}
      </AlertDescription>
    </Alert>
  )
}
