"use client"

import * as React from "react"
import { type FileUIPart } from "ai"
import {
  ArrowUpIcon,
  FileIcon,
  ImageIcon,
  PaperclipIcon,
  PlusIcon,
  SquareIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react"

import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
} from "@workspace/ui/components/attachment"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@workspace/ui/components/command"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@workspace/ui/components/input-group"
import { Kbd } from "@workspace/ui/components/kbd"
import { cn } from "@workspace/ui/lib/utils"
import { ImagePreviewDialog } from "@/modules/ai-agents/components/image-preview-dialog"
import { ModelSelect } from "@/modules/ai-agents/components/model-select"
import { type GatewayModel } from "@/modules/ai-agents/providers/models"

export interface PromptCommandContext {
  input: string
  setInput: React.Dispatch<React.SetStateAction<string>>
  attachments: File[]
  clearAttachments: () => void
  openFilePicker: () => void
  insertAtCursor: (text: string) => void
}

export interface PromptCommand {
  id: string
  label: string
  description?: string
  group?: string
  icon?: LucideIcon
  /** Text inserted in place of the active / or @ token (or appended when triggered from + menu). */
  insertText?: string
  /** Optional custom handler for imperative actions (e.g. attach, clear, model switch). */
  onSelect?: (context: PromptCommandContext) => void
}

export interface PromptFormProps {
  models: GatewayModel[]
  model: string
  onModelChange: (model: string) => void
  effort?: string
  onEffortChange?: (effort: string) => void
  isBusy: boolean
  onSubmit: (text: string, files?: FileUIPart[]) => void
  onStop: () => void
  /** Slash commands triggered when typing `/`. Omit or pass `[]` to disable. */
  commands?: PromptCommand[]
  /** Mentions triggered when typing `@`. Merged with attached files unless `includeAttachmentMentions` is false. */
  mentions?: PromptCommand[]
  /** Extra actions rendered in the `+` dropdown menu below file upload. */
  contextActions?: PromptCommand[]
  /** Automatically expose current file attachments under `@` mentions. @default true */
  includeAttachmentMentions?: boolean
  /** Allow attaching photos and files. @default true */
  allowAttachments?: boolean
  placeholder?: string
  className?: string
}

type TriggerMatch = {
  type: "/" | "@"
  query: string
  start: number
  end: number
}

function detectTriggerAtCursor(
  value: string,
  cursor: number,
  enableSlash: boolean,
  enableMention: boolean
): TriggerMatch | null {
  const beforeCursor = value.slice(0, cursor)

  if (enableSlash) {
    const slashMatch = /(?:^|\s)(\/([a-zA-Z0-9_-]*))$/.exec(beforeCursor)
    if (slashMatch && slashMatch[1] !== undefined) {
      const token = slashMatch[1]
      return {
        type: "/",
        query: slashMatch[2] ?? "",
        start: beforeCursor.length - token.length,
        end: cursor,
      }
    }
  }

  if (enableMention) {
    const mentionMatch = /(?:^|\s)(@([a-zA-Z0-9_.:/-]*))$/.exec(beforeCursor)
    if (mentionMatch && mentionMatch[1] !== undefined) {
      const token = mentionMatch[1]
      return {
        type: "@",
        query: mentionMatch[2] ?? "",
        start: beforeCursor.length - token.length,
        end: cursor,
      }
    }
  }

  return null
}

export function PromptForm({
  models,
  model,
  onModelChange,
  effort = "medium",
  onEffortChange,
  isBusy,
  onSubmit,
  onStop,
  commands = [],
  mentions = [],
  contextActions = [],
  includeAttachmentMentions = true,
  allowAttachments = true,
  placeholder,
  className,
}: PromptFormProps) {
  const [input, setInput] = React.useState("")
  const [attachments, setAttachments] = React.useState<File[]>([])
  const [previewUrls, setPreviewUrls] = React.useState<Map<File, string>>(
    new Map()
  )
  const [isConverting, setIsConverting] = React.useState(false)
  const [trigger, setTrigger] = React.useState<TriggerMatch | null>(null)
  const [activeIndex, setActiveIndex] = React.useState(0)

  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const formRef = React.useRef<HTMLFormElement>(null)
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)
  const itemRefs = React.useRef<Array<HTMLDivElement | null>>([])

  const hasSlash = commands.length > 0
  const hasMentions =
    mentions.length > 0 || (includeAttachmentMentions && attachments.length > 0)

  React.useEffect(() => {
    const urls = new Map<File, string>()
    attachments.forEach((file) => {
      if (file.type.startsWith("image/")) {
        urls.set(file, URL.createObjectURL(file))
      }
    })
    setPreviewUrls(urls)

    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [attachments])

  // Close command menu on outside click
  React.useEffect(() => {
    if (!trigger) return
    const handlePointerDown = (event: PointerEvent) => {
      if (formRef.current && !formRef.current.contains(event.target as Node)) {
        setTrigger(null)
      }
    }
    document.addEventListener("pointerdown", handlePointerDown)
    return () => document.removeEventListener("pointerdown", handlePointerDown)
  }, [trigger])

  const filteredOptions = React.useMemo(() => {
    if (!trigger) return []
    const q = trigger.query.toLowerCase()

    if (trigger.type === "/") {
      return commands.filter(
        (cmd) =>
          cmd.label.toLowerCase().includes(q) ||
          cmd.description?.toLowerCase().includes(q)
      )
    }

    const attachmentMentions: PromptCommand[] = includeAttachmentMentions
      ? attachments.map((file, index) => ({
          id: `attachment-${index}-${file.name}`,
          label: `@${file.name}`,
          description: "Attached file",
          group: "Attachments",
          icon: file.type.startsWith("image/") ? ImageIcon : FileIcon,
          insertText: `@${file.name} `,
        }))
      : []

    return [...attachmentMentions, ...mentions].filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q)
    )
  }, [trigger, commands, mentions, attachments, includeAttachmentMentions])

  const groupedOptions = React.useMemo(() => {
    const groups = new Map<string, PromptCommand[]>()
    const fallbackGroup = trigger?.type === "/" ? "Commands" : "Mentions"
    for (const option of filteredOptions) {
      const groupName = option.group ?? fallbackGroup
      const list = groups.get(groupName) ?? []
      list.push(option)
      groups.set(groupName, list)
    }
    return Array.from(groups.entries())
  }, [filteredOptions, trigger?.type])

  React.useEffect(() => {
    setActiveIndex(0)
  }, [trigger?.type, trigger?.query])

  React.useEffect(() => {
    itemRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" })
  }, [activeIndex])

  const focusWithCursor = React.useCallback((cursor: number) => {
    requestAnimationFrame(() => {
      const el = textareaRef.current
      if (el) {
        el.focus()
        el.setSelectionRange(cursor, cursor)
      }
    })
  }, [])

  const commandContext = React.useMemo<PromptCommandContext>(
    () => ({
      input,
      setInput,
      attachments,
      clearAttachments: () => setAttachments([]),
      openFilePicker: () => fileInputRef.current?.click(),
      insertAtCursor: (text: string) => {
        const el = textareaRef.current
        const start = el?.selectionStart ?? input.length
        const end = el?.selectionEnd ?? input.length
        const nextText = `${input.slice(0, start)}${text}${input.slice(end)}`
        setInput(nextText)
        focusWithCursor(start + text.length)
      },
    }),
    [input, attachments, focusWithCursor]
  )

  const selectOption = React.useCallback(
    (option: PromptCommand) => {
      if (!trigger) return
      const before = input.slice(0, trigger.start)
      const after = input.slice(trigger.end)
      const strippedInput = `${before}${after}`

      setTrigger(null)

      if (option.onSelect) {
        // Strip the active / or @ token first so imperative handlers see clean prompt state
        setInput(strippedInput)
        option.onSelect({
          ...commandContext,
          input: strippedInput,
        })
        return
      }

      const inserted = option.insertText ?? `${option.label} `
      const nextText = `${before}${inserted}${after}`
      setInput(nextText)
      focusWithCursor(before.length + inserted.length)
    },
    [input, trigger, commandContext, focusWithCursor]
  )

  function syncTrigger(value: string, cursor: number | null) {
    if (cursor === null || (!hasSlash && !hasMentions)) {
      setTrigger(null)
      return
    }
    setTrigger(detectTriggerAtCursor(value, cursor, hasSlash, hasMentions))
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || [])
    if (files.length > 0) {
      setAttachments((prev) => [...prev, ...files])
    }
    if (event.target) event.target.value = ""
  }

  function removeAttachment(index: number) {
    setAttachments((prev) => prev.filter((_, i) => i !== index))
  }

  async function handleSubmit(event?: React.FormEvent) {
    event?.preventDefault()
    const text = input.trim()
    if ((!text && attachments.length === 0) || isBusy || isConverting) return

    let fileParts: FileUIPart[] | undefined
    if (attachments.length > 0) {
      setIsConverting(true)
      try {
        fileParts = await Promise.all(
          attachments.map(async (file) => {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader()
              reader.onload = (e) => resolve(e.target?.result as string)
              reader.onerror = reject
              reader.readAsDataURL(file)
            })
            return {
              type: "file" as const,
              mediaType: file.type || "application/octet-stream",
              filename: file.name,
              url: dataUrl,
            }
          })
        )
      } catch (err) {
        console.error("Failed to read attached file:", err)
      } finally {
        setIsConverting(false)
      }
    }

    onSubmit(text, fileParts)
    setInput("")
    setAttachments([])
    setTrigger(null)
  }

  const isMenuOpen = Boolean(trigger)
  const activeValue = filteredOptions[activeIndex]?.id ?? ""

  const resolvedPlaceholder =
    placeholder ??
    (hasSlash && hasMentions
      ? "Send a message... (/ for commands, @ for mentions)"
      : hasSlash
        ? "Send a message... (/ for commands)"
        : hasMentions
          ? "Send a message... (@ for mentions)"
          : "Send a message...")

  const hasPlusMenu = allowAttachments || contextActions.length > 0

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className={cn("relative w-full", className)}
    >
      {isMenuOpen && (
        <div className="absolute inset-x-0 bottom-full z-50 mb-2 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-md">
          <Command
            shouldFilter={false}
            value={activeValue}
            onValueChange={(val) => {
              const idx = filteredOptions.findIndex((o) => o.id === val)
              if (idx !== -1) setActiveIndex(idx)
            }}
          >
            <CommandList className="max-h-60">
              {filteredOptions.length === 0 ? (
                <CommandEmpty>
                  {trigger?.type === "/"
                    ? "No matching commands."
                    : "No matching mentions."}
                </CommandEmpty>
              ) : (
                groupedOptions.map(([groupName, options]) => (
                  <CommandGroup key={groupName} heading={groupName}>
                    {options.map((option) => {
                      const flatIndex = filteredOptions.indexOf(option)
                      const Icon = option.icon
                      return (
                        <CommandItem
                          key={option.id}
                          ref={(el) => {
                            itemRefs.current[flatIndex] = el
                          }}
                          value={option.id}
                          onMouseEnter={() => setActiveIndex(flatIndex)}
                          onMouseDown={(event) => {
                            event.preventDefault()
                            selectOption(option)
                          }}
                          onSelect={() => selectOption(option)}
                          className="cursor-pointer justify-between"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            {Icon && <Icon className="text-muted-foreground" />}
                            <span className="font-medium">{option.label}</span>
                            {option.description && (
                              <span className="truncate text-xs text-muted-foreground">
                                {option.description}
                              </span>
                            )}
                          </div>
                        </CommandItem>
                      )
                    })}
                  </CommandGroup>
                ))
              )}
            </CommandList>
            <div className="flex items-center justify-between border-t border-border bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground">
              <span>
                {trigger?.type === "/" ? "Slash commands" : "Mentions"}
              </span>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <Kbd>↑</Kbd>
                  <Kbd>↓</Kbd>
                  Navigate
                </span>
                <span className="inline-flex items-center gap-1">
                  <Kbd>↵</Kbd>
                  Select
                </span>
                <span className="inline-flex items-center gap-1">
                  <Kbd>Esc</Kbd>
                  Close
                </span>
              </div>
            </div>
          </Command>
        </div>
      )}

      <InputGroup className="flex-col rounded-2xl border border-border/80 bg-background shadow-xs focus-within:border-ring dark:bg-card">
        {attachments.length > 0 && (
          <AttachmentGroup className="w-full flex-wrap gap-2 px-3 pt-3">
            {attachments.map((file, index) => {
              const isImage = file.type.startsWith("image/")
              const previewUrl = previewUrls.get(file)
              const chip = (
                <Attachment size="xs" state="done">
                  {isImage && previewUrl ? (
                    <AttachmentMedia variant="image">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewUrl}
                        alt={file.name}
                        className="size-full object-cover"
                      />
                    </AttachmentMedia>
                  ) : (
                    <AttachmentMedia variant="icon">
                      {isImage ? <ImageIcon /> : <FileIcon />}
                    </AttachmentMedia>
                  )}
                  <AttachmentContent>
                    <AttachmentTitle className="max-w-32 truncate">
                      {file.name}
                    </AttachmentTitle>
                  </AttachmentContent>
                  <AttachmentActions>
                    <AttachmentAction
                      aria-label="Remove attachment"
                      onClick={(e) => {
                        e.stopPropagation()
                        removeAttachment(index)
                      }}
                    >
                      <XIcon />
                    </AttachmentAction>
                  </AttachmentActions>
                </Attachment>
              )

              return isImage && previewUrl ? (
                <ImagePreviewDialog
                  key={index}
                  src={previewUrl}
                  filename={file.name}
                >
                  {chip}
                </ImagePreviewDialog>
              ) : (
                <React.Fragment key={index}>{chip}</React.Fragment>
              )
            })}
          </AttachmentGroup>
        )}
        <InputGroupTextarea
          ref={textareaRef}
          placeholder={resolvedPlaceholder}
          className="max-h-48 min-h-14 resize-none p-3.5 text-sm"
          value={input}
          onChange={(event) => {
            const nextValue = event.target.value
            setInput(nextValue)
            syncTrigger(nextValue, event.target.selectionStart)
          }}
          onClick={(event) => {
            syncTrigger(
              event.currentTarget.value,
              event.currentTarget.selectionStart
            )
          }}
          onKeyUp={(event) => {
            if (
              event.key === "ArrowLeft" ||
              event.key === "ArrowRight" ||
              event.key === "Home" ||
              event.key === "End"
            ) {
              syncTrigger(
                event.currentTarget.value,
                event.currentTarget.selectionStart
              )
            }
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return

            if (isMenuOpen) {
              if (event.key === "Escape") {
                event.preventDefault()
                setTrigger(null)
                return
              }

              if (filteredOptions.length > 0) {
                if (event.key === "ArrowDown") {
                  event.preventDefault()
                  setActiveIndex((prev) => (prev + 1) % filteredOptions.length)
                  return
                }
                if (event.key === "ArrowUp") {
                  event.preventDefault()
                  setActiveIndex(
                    (prev) =>
                      (prev - 1 + filteredOptions.length) %
                      filteredOptions.length
                  )
                  return
                }
                if (event.key === "Enter" || event.key === "Tab") {
                  const chosen = filteredOptions[activeIndex]
                  if (chosen) {
                    event.preventDefault()
                    selectOption(chosen)
                    return
                  }
                }
              }
            }

            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault()
              formRef.current?.requestSubmit()
            }
          }}
        />
        <InputGroupAddon align="block-end" className="p-2 pt-0">
          {hasPlusMenu && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <InputGroupButton
                    aria-label="Add context"
                    type="button"
                    size="icon-sm"
                    variant="outline"
                    className="rounded-full"
                  >
                    <PlusIcon />
                  </InputGroupButton>
                }
              />
              <DropdownMenuContent align="start" side="top" className="w-48">
                {allowAttachments && (
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <PaperclipIcon />
                      Add Photos & Files
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                )}
                {allowAttachments && contextActions.length > 0 && (
                  <DropdownMenuSeparator />
                )}
                {contextActions.length > 0 && (
                  <DropdownMenuGroup>
                    {contextActions.map((action) => {
                      const Icon = action.icon
                      return (
                        <DropdownMenuItem
                          key={action.id}
                          onClick={() => {
                            if (action.onSelect) {
                              action.onSelect(commandContext)
                            } else if (action.insertText) {
                              commandContext.insertAtCursor(action.insertText)
                            }
                          }}
                        >
                          {Icon && <Icon />}
                          {action.label}
                        </DropdownMenuItem>
                      )
                    })}
                  </DropdownMenuGroup>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {allowAttachments && (
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={handleFileChange}
            />
          )}

          <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-1.5">
            <ModelSelect
              models={models}
              value={model}
              onValueChange={onModelChange}
              effort={effort}
              onEffortChange={onEffortChange}
            />
            {isBusy ? (
              <InputGroupButton
                type="button"
                size="icon-sm"
                variant="outline"
                className="rounded-full"
                aria-label="Stop generating"
                onClick={onStop}
              >
                <SquareIcon className="size-3.5 fill-current" />
              </InputGroupButton>
            ) : (
              <InputGroupButton
                type="submit"
                size="icon-sm"
                variant="default"
                className="rounded-full"
                aria-label="Send message"
                disabled={!input.trim() && attachments.length === 0}
              >
                <ArrowUpIcon />
                <span className="sr-only">Send</span>
              </InputGroupButton>
            )}
          </div>
        </InputGroupAddon>
      </InputGroup>
    </form>
  )
}
