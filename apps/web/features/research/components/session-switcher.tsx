"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ResearchSessionDto } from "@buywise/dtos/research"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import { cn } from "@workspace/ui/lib/utils"
import { ChevronDownIcon, PlusIcon, Trash2Icon } from "lucide-react"

import { APP_ROUTES } from "@/constants/app-routes"

export interface SessionSwitcherProps {
  readonly sessions: readonly ResearchSessionDto[]
  readonly activeSessionId?: string | null
  readonly activeTitle?: string
  readonly onDeleteSession?: (sessionId: string) => void
}

export function SessionSwitcher({
  sessions,
  activeSessionId = null,
  activeTitle,
  onDeleteSession,
}: SessionSwitcherProps) {
  const router = useRouter()
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [deletingSession, setDeletingSession] =
    useState<ResearchSessionDto | null>(null)

  const activeSession = sessions.find((s) => s.id === activeSessionId)
  const displayTitle = activeTitle ?? activeSession?.rawInput ?? "New research"

  const filteredSessions = useMemo(() => {
    const trimmed = search.trim().toLowerCase()
    if (!trimmed) {
      return sessions
    }
    return sessions.filter((s) => s.rawInput.toLowerCase().includes(trimmed))
  }, [sessions, search])

  return (
    <>
      <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
        <PopoverTrigger
          render={
            <Button
              variant="ghost"
              size="sm"
              className="h-8 max-w-60 justify-between gap-1.5 px-2 font-semibold text-foreground sm:max-w-80"
            />
          }
        >
          <span className="truncate">{displayTitle}</span>
          <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 p-0">
          <div className="flex items-center justify-between gap-2 border-b border-border p-2">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search sessions..."
              className="h-8 text-xs"
            />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="New research"
              onClick={() => {
                setPopoverOpen(false)
                router.push(APP_ROUTES.RESEARCH)
              }}
            >
              <PlusIcon className="size-4" />
            </Button>
          </div>
          <div className="max-h-72 overflow-y-auto p-1.5">
            {filteredSessions.length === 0 ? (
              <p className="px-2 py-4 text-center text-xs text-muted-foreground">
                No matching research sessions.
              </p>
            ) : (
              <div className="flex flex-col gap-0.5">
                {filteredSessions.map((session) => {
                  const isActive = session.id === activeSessionId
                  return (
                    <div
                      key={session.id}
                      className={cn(
                        "group flex items-center justify-between gap-1 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted",
                        isActive && "bg-muted font-medium"
                      )}
                    >
                      <Link
                        href={APP_ROUTES.RESEARCH_SESSION(session.id)}
                        onClick={() => setPopoverOpen(false)}
                        className="flex min-w-0 flex-1 flex-col"
                      >
                        <span className="truncate text-xs font-medium text-foreground">
                          {session.rawInput}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {new Date(session.createdAt).toLocaleDateString()}
                        </span>
                      </Link>
                      {onDeleteSession ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label="Delete session"
                          className="opacity-0 group-hover:opacity-100"
                          onClick={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                            setDeletingSession(session)
                            setPopoverOpen(false)
                          }}
                        >
                          <Trash2Icon className="size-3 text-muted-foreground" />
                        </Button>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </PopoverContent>
      </Popover>

      <AlertDialog
        open={Boolean(deletingSession)}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingSession(null)
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete research session?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes this research session and its report.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deletingSession && onDeleteSession) {
                  onDeleteSession(deletingSession.id)
                }
                setDeletingSession(null)
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
