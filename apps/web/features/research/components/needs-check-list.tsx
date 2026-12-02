"use client"

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { CheckSquareIcon } from "lucide-react"

export interface NeedsCheckListProps {
  readonly items: readonly string[]
}

export function NeedsCheckList({ items }: NeedsCheckListProps) {
  if (items.length === 0) {
    return null
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <CheckSquareIcon aria-hidden="true" />
          <span>Verify Before Buying</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
          {items.map((item, idx) => (
            <li key={`${idx}-${item}`} className="flex items-start gap-2">
              <span aria-hidden="true">•</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
