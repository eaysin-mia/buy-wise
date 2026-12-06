"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import { Input } from "@workspace/ui/components/input"
import {
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@workspace/ui/components/sidebar"
import {
  HistoryIcon,
  MoreHorizontalIcon,
  PencilIcon,
  SearchIcon,
  SquarePenIcon,
  Trash2Icon,
} from "lucide-react"

import { APP_ROUTES } from "@/constants/app-routes"
import {
  useDeleteResearch,
  useRenameResearch,
} from "@/features/research/hooks/mutations"
import { useResearchHistory } from "@/features/research/hooks/queries"

const RECENT_RESEARCH_LIMIT = 8
const ALL_RESEARCH_LIMIT = 50

function truncateLabel(value: string, max = 36) {
  if (value.length <= max) return value
  return `${value.slice(0, max - 1).trimEnd()}…`
}

function getSessionLabel(session: ResearchSessionDto): string {
  return session.title ?? session.rawInput
}

export function NavRecentResearch({
  renderLink,
}: {
  renderLink?: (url: string) => React.ReactElement
}) {
  const pathname = usePathname()
  const router = useRouter()
  const { isMobile, setOpenMobile } = useSidebar()
  const historyQuery = useResearchHistory({ limit: RECENT_RESEARCH_LIMIT })
  const allHistoryQuery = useResearchHistory({ limit: ALL_RESEARCH_LIMIT })
  const [allOpen, setAllOpen] = React.useState(false)
  const [search, setSearch] = React.useState("")
  const [renamingSession, setRenamingSession] =
    React.useState<ResearchSessionDto | null>(null)
  const [renameValue, setRenameValue] = React.useState("")
  const [deletingSession, setDeletingSession] =
    React.useState<ResearchSessionDto | null>(null)

  const deleteMutation = useDeleteResearch()
  const renameMutation = useRenameResearch()

  const sessions = historyQuery.data?.items ?? []
  const allSessions = allHistoryQuery.data?.items ?? sessions
  const filteredAllSessions = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return allSessions
    return allSessions.filter((s) =>
      getSessionLabel(s).toLowerCase().includes(q)
    )
  }, [allSessions, search])

  const closeMobile = React.useCallback(() => {
    if (isMobile) setOpenMobile(false)
  }, [isMobile, setOpenMobile])

  const linkRender = React.useCallback(
    (url: string) =>
      renderLink ? renderLink(url) : <Link href={url} onClick={closeMobile} />,
    [closeMobile, renderLink]
  )

  const openRenameDialog = (session: ResearchSessionDto) => {
    setRenamingSession(session)
    setRenameValue(getSessionLabel(session))
  }

  const handleConfirmRename = (e: React.FormEvent) => {
    e.preventDefault()
    if (!renamingSession) return
    const trimmed = renameValue.trim()
    if (!trimmed) return
    const target = renamingSession
    renameMutation.mutate(
      { sessionId: target.id, input: { title: trimmed } },
      {
        onSuccess: () => {
          setRenamingSession(null)
        },
      }
    )
  }

  const handleConfirmDelete = () => {
    if (!deletingSession) return
    const target = deletingSession
    setDeletingSession(null)
    deleteMutation.mutate(target.id, {
      onSuccess: () => {
        const deletedUrl = APP_ROUTES.RESEARCH_SESSION(target.id)
        if (pathname === deletedUrl || pathname.startsWith(`${deletedUrl}/`)) {
          router.push(APP_ROUTES.RESEARCH)
        }
      },
    })
  }

  const isNewResearchActive = pathname === APP_ROUTES.RESEARCH

  return (
    <>
      <SidebarGroup>
        <SidebarGroupLabel>Recent research</SidebarGroupLabel>
        {sessions.length > 0 ? (
          <SidebarGroupAction
            aria-label="Search all research"
            title="Search all research"
            onClick={() => setAllOpen(true)}
          >
            <SearchIcon />
            <span className="sr-only">Search all research</span>
          </SidebarGroupAction>
        ) : null}
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={isNewResearchActive}
              tooltip="New research"
              render={linkRender(APP_ROUTES.RESEARCH)}
            >
              <SquarePenIcon />
              <span>New research</span>
            </SidebarMenuButton>
          </SidebarMenuItem>

          {historyQuery.isLoading ? (
            <SidebarMenuItem className="group-data-[collapsible=icon]:hidden">
              <SidebarMenuButton
                disabled
                className="text-sidebar-foreground/70"
              >
                <span>Loading...</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ) : null}

          {!historyQuery.isLoading && historyQuery.error ? (
            <SidebarMenuItem className="group-data-[collapsible=icon]:hidden">
              <SidebarMenuButton
                disabled
                className="text-sidebar-foreground/70"
              >
                <span>Unable to load research</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ) : null}

          {!historyQuery.isLoading &&
          !historyQuery.error &&
          sessions.length === 0 ? (
            <SidebarMenuItem className="group-data-[collapsible=icon]:hidden">
              <SidebarMenuButton
                disabled
                className="text-sidebar-foreground/70"
              >
                <span>No recent research</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ) : null}

          {sessions.map((session) => {
            const label = getSessionLabel(session)
            const url = APP_ROUTES.RESEARCH_SESSION(session.id)
            const isActive = pathname === url || pathname.startsWith(`${url}/`)
            return (
              <SidebarMenuItem
                key={session.id}
                className="group-data-[collapsible=icon]:hidden"
              >
                <SidebarMenuButton
                  isActive={isActive}
                  tooltip={label}
                  render={linkRender(url)}
                >
                  <HistoryIcon />
                  <span>{truncateLabel(label)}</span>
                </SidebarMenuButton>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <SidebarMenuAction
                        showOnHover
                        aria-label={`Actions for ${label}`}
                      />
                    }
                  >
                    <MoreHorizontalIcon />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent side="right" align="start">
                    <DropdownMenuItem onClick={() => openRenameDialog(session)}>
                      <PencilIcon />
                      <span>Rename</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setDeletingSession(session)}
                    >
                      <Trash2Icon />
                      <span>Delete</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </SidebarMenuItem>
            )
          })}
        </SidebarMenu>
      </SidebarGroup>

      <Dialog open={allOpen} onOpenChange={setAllOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>All research</DialogTitle>
            <DialogDescription>
              Search, open, rename, or delete your saved research sessions.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search research sessions…"
            className="h-9 text-sm"
          />
          <div className="flex max-h-72 flex-col gap-1 overflow-y-auto">
            {filteredAllSessions.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No matching research sessions.
              </p>
            ) : (
              filteredAllSessions.map((session) => {
                const label = getSessionLabel(session)
                const url = APP_ROUTES.RESEARCH_SESSION(session.id)
                return (
                  <div
                    key={session.id}
                    className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-muted"
                  >
                    <Link
                      href={url}
                      onClick={() => {
                        setAllOpen(false)
                        closeMobile()
                      }}
                      className="min-w-0 flex-1 truncate text-sm font-medium text-foreground"
                    >
                      {label}
                    </Link>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Rename ${label}`}
                        onClick={() => openRenameDialog(session)}
                        className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
                      >
                        <PencilIcon className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${label}`}
                        onClick={() => setDeletingSession(session)}
                        className="rounded p-1 text-muted-foreground hover:bg-background hover:text-destructive"
                      >
                        <Trash2Icon className="size-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(renamingSession)}
        onOpenChange={(open) => {
          if (!open) setRenamingSession(null)
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <form onSubmit={handleConfirmRename} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Rename research</DialogTitle>
              <DialogDescription>
                Give this research session a clearer title.
              </DialogDescription>
            </DialogHeader>
            <Input
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              placeholder="Research title"
              maxLength={200}
              autoFocus
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenamingSession(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={renameMutation.isPending || !renameValue.trim()}
              >
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deletingSession)}
        onOpenChange={(open) => {
          if (!open) setDeletingSession(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete research session?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes this research session, report, and chat
              history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
