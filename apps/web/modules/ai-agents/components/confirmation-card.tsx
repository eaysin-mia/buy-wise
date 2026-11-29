"use client"

import * as React from "react"
import { ShieldAlertIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@workspace/ui/components/item"

export function ConfirmationCard({
  title,
  description,
  onApprove,
  onDeny,
}: {
  title: string
  description?: string
  onApprove: () => void
  onDeny: () => void
}) {
  return (
    <div className="my-2 w-full max-w-xl rounded-xl border border-border bg-card p-4 shadow-xs">
      <Item>
        <ItemMedia variant="icon">
          <ShieldAlertIcon className="size-5 text-amber-500" />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>{title}</ItemTitle>
          {description && <ItemDescription>{description}</ItemDescription>}
        </ItemContent>
        <ItemActions className="gap-2">
          <Button variant="outline" size="sm" onClick={onDeny}>
            Deny
          </Button>
          <Button variant="default" size="sm" onClick={onApprove}>
            Approve
          </Button>
        </ItemActions>
      </Item>
    </div>
  )
}
