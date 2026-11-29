"use client"

import * as React from "react"
import { ChevronDownIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"

import type { ChatThread } from "@/modules/ai-agents/dtos/thread.dto"
import { formatThreadDate } from "@/modules/ai-agents/utils/threads.storage"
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
import { Input } from "@workspace/ui/components/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import { cn } from "@workspace/ui/lib/utils"

interface ThreadSwitcherProps {
  threads: ChatThread[]
  activeThreadId: string | null
  onSelectThread: (thread: ChatThread) => void
  onNewThread: () => void
  onRenameThread: (threadId: string, newTitle: string) => void
  onDeleteThread: (threadId: string) => void
}

export function ThreadSwitcher({
  threads,
  activeThreadId,
  onSelectThread,
  onNewThread,
  onRenameThread,
  onDeleteThread,
}: ThreadSwitcherProps) {
  const [popoverOpen, setPopoverOpen] = React.useState(false)
  const [search, setSearch] = React.useState("")

  // Rename Dialog state
  const [renamingThread, setRenamingThread] = React.useState<ChatThread | null>(
    null
  )
  const [renameTitle, setRenameTitle] = React.useState("")

  // Delete Confirmation Alert state
  const [deletingThread, setDeletingThread] = React.useState<ChatThread | null>(
    null
  )

  const activeThread = threads.find((t) => t.id === activeThreadId)
  const displayTitle = activeThread ? activeThread.title : "New chat"

  const filteredThreads = React.useMemo(() => {
    const trimmed = search.trim().toLowerCase()
    if (!trimmed) return threads
    return threads.filter((t) => t.title.toLowerCase().includes(trimmed))
  }, [threads, search])

  function handleOpenRenameDialog(thread: ChatThread, e: React.MouseEvent) {
    e.stopPropagation()
    setRenamingThread(thread)
    setRenameTitle(thread.title)
    setPopoverOpen(false)
  }

  function handleSaveRename(e: React.FormEvent) {
    e.preventDefault()
    if (!renamingThread) return
    const trimmed = renameTitle.trim()
    if (trimmed && trimmed !== renamingThread.title) {
      onRenameThread(renamingThread.id, trimmed)
    }
    setRenamingThread(null)
  }

  function handleOpenDeleteDialog(thread: ChatThread, e: React.MouseEvent) {
    e.stopPropagation()
    setDeletingThread(thread)
    setPopoverOpen(false)
  }

  function handleConfirmDelete() {
    if (!deletingThread) return
    onDeleteThread(deletingThread.id)
    setDeletingThread(null)
  }

  return (
    <>
      <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              className="group flex max-w-full items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-foreground transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="xs:max-w-[220px] max-w-[160px] truncate sm:max-w-md md:max-w-lg lg:max-w-xl">
                {displayTitle}
              </span>
              <ChevronDownIcon
                className={cn(
                  "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
                  popoverOpen && "rotate-180"
                )}
              />
            </button>
          }
        />
        <PopoverContent
          align="start"
          side="bottom"
          sideOffset={6}
          className="w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-border/80 bg-popover/95 p-2 shadow-2xl backdrop-blur-md sm:w-80"
        >
          <div className="relative">
            <input
              type="text"
              placeholder="Chat history"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-border/70 bg-muted/20 px-3 py-1.5 text-sm text-foreground transition-colors placeholder:text-muted-foreground/70 focus:border-ring focus:bg-background focus:ring-1 focus:ring-ring focus:outline-none"
            />
          </div>

          <div className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
            {filteredThreads.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                {search.trim()
                  ? "No chats match your search."
                  : "No chat history yet."}
              </div>
            ) : (
              filteredThreads.map((thread) => {
                const isActive = thread.id === activeThreadId

                return (
                  <div
                    key={thread.id}
                    onClick={() => {
                      onSelectThread(thread)
                      setPopoverOpen(false)
                    }}
                    className={cn(
                      "group flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1 text-sm transition-colors",
                      isActive
                        ? "bg-muted font-medium text-foreground"
                        : "text-foreground/90 hover:bg-muted/60 hover:text-foreground"
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {thread.title}
                    </span>

                    <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                      <button
                        type="button"
                        aria-label="Rename conversation"
                        onClick={(e) => handleOpenRenameDialog(thread, e)}
                        className="rounded-md p-1.5 text-muted-foreground opacity-70 transition-opacity hover:bg-background hover:text-foreground hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none active:scale-95 sm:opacity-0 sm:group-hover:opacity-100"
                      >
                        <PencilIcon className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete conversation"
                        onClick={(e) => handleOpenDeleteDialog(thread, e)}
                        className="rounded-md p-1.5 text-muted-foreground opacity-70 transition-opacity hover:bg-destructive/10 hover:text-destructive hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none active:scale-95 sm:opacity-0 sm:group-hover:opacity-100"
                      >
                        <Trash2Icon className="size-3.5" />
                      </button>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatThreadDate(thread.updatedAt || thread.createdAt)}
                      </span>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          <div className="border-t border-border/50 pt-1">
            <button
              type="button"
              onClick={() => {
                onNewThread()
                setPopoverOpen(false)
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
            >
              <PlusIcon className="size-4" />
              <span>New chat</span>
            </button>
          </div>
        </PopoverContent>
      </Popover>

      {/* Rename Conversation Dialog */}
      <Dialog
        open={!!renamingThread}
        onOpenChange={(open) => {
          if (!open) setRenamingThread(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Rename conversation</DialogTitle>
            <DialogDescription>
              Enter a new title for this conversation.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveRename} className="space-y-4">
            <Input
              value={renameTitle}
              onChange={(e) => setRenameTitle(e.target.value)}
              placeholder="Conversation title"
              autoFocus
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenamingThread(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!renameTitle.trim()}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Alert Dialog */}
      <AlertDialog
        open={!!deletingThread}
        onOpenChange={(open) => {
          if (!open) setDeletingThread(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete chat?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this conversation and its history.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeletingThread(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={handleConfirmDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
