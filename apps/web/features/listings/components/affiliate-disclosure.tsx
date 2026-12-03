import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { InfoIcon } from "lucide-react"

import { MESSAGES } from "@/constants/messages"

export interface AffiliateDisclosureProps {
  readonly text?: string
  readonly className?: string
}

export function AffiliateDisclosure({
  text = MESSAGES.product.affiliateDisclosureDefault,
  className,
}: AffiliateDisclosureProps) {
  return (
    <Alert className={className}>
      <InfoIcon aria-hidden="true" />
      <AlertTitle>Affiliate disclosure</AlertTitle>
      <AlertDescription>{text}</AlertDescription>
    </Alert>
  )
}
