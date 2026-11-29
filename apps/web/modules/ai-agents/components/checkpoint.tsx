"use client"

import * as React from "react"
import { BookmarkIcon, HistoryIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Marker,
  MarkerContent,
  MarkerIcon,
} from "@workspace/ui/components/marker"

export function Checkpoint({ onRestore }: { onRestore: () => void }) {
  return (
    <div className="py-2">
      <Marker variant="separator">
        <MarkerIcon>
          <BookmarkIcon className="size-3.5 text-muted-foreground" />
        </MarkerIcon>
        <MarkerContent>
          <Button
            variant="ghost"
            size="xs"
            onClick={onRestore}
            className="h-6 text-xs text-muted-foreground hover:text-foreground"
          >
            <HistoryIcon data-icon="inline-start" />
            Branch from here
          </Button>
        </MarkerContent>
      </Marker>
    </div>
  )
}
