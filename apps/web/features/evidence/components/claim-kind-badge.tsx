import type { ClaimKind } from "@buywise/dtos"
import { Badge } from "@workspace/ui/components/badge"
import {
  ActivityIcon,
  FileTextIcon,
  FlaskConicalIcon,
  MessageSquareIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react"

import { MESSAGES } from "@/constants/messages"
import { cn } from "@/utils"

export interface ClaimKindBadgeProps {
  readonly kind: ClaimKind
  readonly className?: string
}

const KIND_STYLE: Record<ClaimKind, string> = {
  SOURCE_CLAIM: "border-kind-source-claim/40 text-kind-source-claim",
  INDEPENDENT_MEASUREMENT: "border-kind-measured/40 text-kind-measured",
  USER_OPINION: "border-kind-user-opinion/40 text-kind-user-opinion",
  COMMUNITY_OPINION: "border-kind-community/40 text-kind-community",
  SYSTEM_OBSERVATION: "border-kind-system/40 text-kind-system",
  AI_DERIVED: "border-kind-ai/40 text-kind-ai",
}

function KindIcon({ kind }: { readonly kind: ClaimKind }) {
  switch (kind) {
    case "SOURCE_CLAIM":
      return <FileTextIcon data-icon="inline-start" aria-hidden="true" />
    case "INDEPENDENT_MEASUREMENT":
      return <FlaskConicalIcon data-icon="inline-start" aria-hidden="true" />
    case "USER_OPINION":
      return <MessageSquareIcon data-icon="inline-start" aria-hidden="true" />
    case "COMMUNITY_OPINION":
      return <UsersIcon data-icon="inline-start" aria-hidden="true" />
    case "SYSTEM_OBSERVATION":
      return <ActivityIcon data-icon="inline-start" aria-hidden="true" />
    case "AI_DERIVED":
      return <SparklesIcon data-icon="inline-start" aria-hidden="true" />
  }
}

export function ClaimKindBadge({ kind, className }: ClaimKindBadgeProps) {
  return (
    <Badge variant="outline" className={cn(KIND_STYLE[kind], className)}>
      <KindIcon kind={kind} />
      <span>{MESSAGES.claimKind[kind]}</span>
    </Badge>
  )
}
