"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { QueryInputType } from "@buywise/dtos/research"
import { Badge } from "@workspace/ui/components/badge"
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
  DropdownMenuLabel,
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import { Separator } from "@workspace/ui/components/separator"
import { Spinner } from "@workspace/ui/components/spinner"
import {
  ArrowUpIcon,
  AtSignIcon,
  CpuIcon,
  LinkIcon,
  type LucideIcon,
  MessageSquareTextIcon,
  PlusIcon,
  RefreshCwIcon,
  ScaleIcon,
  ShuffleIcon,
  SquareIcon,
  TagIcon,
  XIcon,
  ZapIcon,
} from "lucide-react"

import { MESSAGES } from "@/constants/messages"
import { useSearchProducts } from "@/features/catalog/hooks/queries"

export type ResearchSlashCommand =
  | "/quick"
  | "/compare"
  | "/alternatives"
  | "/prices"
  | "/specs"
  | "/reviews"
  | "/refresh"
  | "/url"

const SLASH_ACTIONS: ReadonlyArray<{
  readonly command: ResearchSlashCommand
  readonly label: string
  readonly description: string
  readonly icon: LucideIcon
}> = [
  {
    command: "/quick",
    label: "Quick answer",
    description: "Instant answer from cached data when available",
    icon: ZapIcon,
  },
  {
    command: "/compare",
    label: "Compare variants",
    description: "Open side-by-side comparison for attached items",
    icon: ScaleIcon,
  },
  {
    command: "/alternatives",
    label: "Find alternatives",
    description: "Explore cheaper, similar, or upgrade products",
    icon: ShuffleIcon,
  },
  {
    command: "/prices",
    label: "Check prices",
    description: "Inspect current seller offers and 90d price status",
    icon: TagIcon,
  },
  {
    command: "/specs",
    label: "View specs",
    description: "Inspect normalized specifications and conflicts",
    icon: CpuIcon,
  },
  {
    command: "/reviews",
    label: "Review intelligence",
    description: "Focus research on recurring issues and pros/concerns",
    icon: MessageSquareTextIcon,
  },
  {
    command: "/refresh",
    label: "Refresh data",
    description: "Queue fresh seller/price checks for a product",
    icon: RefreshCwIcon,
  },
  {
    command: "/url",
    label: "Paste product URL",
    description: "Resolve or ingest a supported store product page",
    icon: LinkIcon,
  },
]

export interface AttachedProductMention {
  readonly productId: string
  readonly variantId?: string
  readonly slug?: string
  readonly label: string
}

export function detectQueryInputType(raw: string): QueryInputType {
  const trimmed = raw.trim()
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return "URL"
  }
  if (
    trimmed.split(/\s+/).length <= 5 &&
    !/\b(best|which|should|for|under|between|vs|or|need|recommend)\b/i.test(
      trimmed
    )
  ) {
    return "PRODUCT_NAME"
  }
  return "NATURAL_LANGUAGE"
}

interface ActiveTrigger {
  readonly kind: "slash" | "mention"
  readonly query: string
  readonly startIndex: number
  readonly endIndex: number
}

function detectTriggerAtCursor(
  value: string,
  cursorPos: number
): ActiveTrigger | null {
  const before = value.slice(0, cursorPos)
  const atIndex = before.lastIndexOf("@")
  const slashIndex = before.lastIndexOf("/")
  const index = Math.max(atIndex, slashIndex)

  if (index < 0) {
    return null
  }

  if (index > 0 && !/\s/.test(before[index - 1] ?? "")) {
    return null
  }

  const fragment = before.slice(index + 1)
  if (/\s/.test(fragment)) {
    return null
  }

  return {
    kind: index === slashIndex ? "slash" : "mention",
    query: fragment,
    startIndex: index,
    endIndex: cursorPos,
  }
}

export interface ResearchComposerProps {
  readonly placeholder?: string
  readonly isPending?: boolean
  readonly isActive?: boolean
  readonly initialMentions?: readonly AttachedProductMention[]
  readonly onSubmit: (payload: {
    readonly rawInput: string
    readonly inputType: QueryInputType
    readonly productIds: string[]
    readonly variantIds: string[]
  }) => void | Promise<void>
  readonly onCancel?: () => void
  readonly onSlashAction?: (
    command: ResearchSlashCommand,
    mentions: readonly AttachedProductMention[]
  ) => void
  readonly focusRequest?: {
    readonly id: number
    readonly prefill?: string
  } | null
  readonly className?: string
}

export function ResearchComposer({
  placeholder = MESSAGES.research.composerPlaceholder,
  isPending = false,
  isActive = false,
  initialMentions = [],
  onSubmit,
  onCancel,
  onSlashAction,
  focusRequest = null,
  className,
}: ResearchComposerProps) {
  const [text, setText] = useState("")
  const [mentions, setMentions] =
    useState<readonly AttachedProductMention[]>(initialMentions)
  const [trigger, setTrigger] = useState<ActiveTrigger | null>(null)
  const [highlightedIndex, setHighlightedIndex] = useState(0)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!focusRequest) {
      return
    }
    if (focusRequest.prefill && text.trim().length === 0) {
      setText(focusRequest.prefill)
    }
    textareaRef.current?.focus()
  }, [focusRequest?.id])

  const searchResult = useSearchProducts(
    { q: trigger?.query.trim() || undefined, limit: 8 },
    trigger?.kind === "mention"
  )

  const filteredSlashActions =
    trigger?.kind === "slash"
      ? SLASH_ACTIONS.filter((action) => {
          const q = trigger.query.toLowerCase()
          return (
            action.command.toLowerCase().includes(`/${q}`) ||
            action.label.toLowerCase().includes(q)
          )
        })
      : []

  const mentionItems =
    trigger?.kind === "mention" ? (searchResult.data?.items ?? []) : []

  const activeItemCount =
    trigger?.kind === "slash"
      ? filteredSlashActions.length
      : trigger?.kind === "mention"
        ? mentionItems.length
        : 0

  useEffect(() => {
    setHighlightedIndex(0)
  }, [trigger?.kind, trigger?.query])

  const stripTriggerText = useCallback(
    (replacement = "") => {
      if (!trigger) {
        return text
      }
      const next =
        text.slice(0, trigger.startIndex) +
        replacement +
        text.slice(trigger.endIndex)
      setText(next)
      setTrigger(null)
      requestAnimationFrame(() => {
        const el = textareaRef.current
        if (el) {
          const pos = trigger.startIndex + replacement.length
          el.focus()
          el.setSelectionRange(pos, pos)
        }
      })
      return next
    },
    [text, trigger]
  )

  const handleAddMention = useCallback(
    (item: AttachedProductMention) => {
      setMentions((prev) =>
        prev.some((m) => m.productId === item.productId)
          ? prev
          : [...prev, item].slice(0, 5)
      )
      stripTriggerText("")
    },
    [stripTriggerText]
  )

  const handleRemoveMention = (productId: string) => {
    setMentions((prev) => prev.filter((m) => m.productId !== productId))
  }

  const handleSelectSlash = useCallback(
    (command: ResearchSlashCommand) => {
      const nextText = stripTriggerText("")
      if (onSlashAction) {
        onSlashAction(command, mentions)
        return
      }
      const prefix = command === "/url" ? "" : `${command} `
      setText(prefix ? `${prefix}${nextText.trimStart()}` : nextText)
    },
    [mentions, onSlashAction, stripTriggerText]
  )

  const insertTokenAtCursor = (token: string) => {
    const el = textareaRef.current
    const start = el?.selectionStart ?? text.length
    const end = el?.selectionEnd ?? text.length
    const needsSpaceBefore = start > 0 && !/\s/.test(text[start - 1] ?? "")
    const prefix = needsSpaceBefore ? ` ${token}` : token
    const next = text.slice(0, start) + prefix + text.slice(end)
    const nextCursor = start + prefix.length
    setText(next)
    setTrigger(detectTriggerAtCursor(next, nextCursor))
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(nextCursor, nextCursor)
    })
  }

  const handleSubmit = async () => {
    const trimmed = text.trim()
    if (!trimmed || isPending) {
      return
    }
    const productIds = mentions.map((m) => m.productId)
    const variantIds = mentions
      .map((m) => m.variantId)
      .filter((id): id is string => Boolean(id))

    try {
      await onSubmit({
        rawInput: trimmed,
        inputType: detectQueryInputType(trimmed),
        productIds,
        variantIds,
      })
      setText("")
      setTrigger(null)
    } catch {
      // Preserve draft text when submission fails so user can edit or retry
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (trigger && activeItemCount > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault()
        setHighlightedIndex((prev) => (prev + 1) % activeItemCount)
        return
      }
      if (e.key === "ArrowUp") {
        e.preventDefault()
        setHighlightedIndex(
          (prev) => (prev - 1 + activeItemCount) % activeItemCount
        )
        return
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault()
        if (trigger.kind === "slash") {
          const picked = filteredSlashActions[highlightedIndex]
          if (picked) {
            handleSelectSlash(picked.command)
          }
        } else {
          const picked = mentionItems[highlightedIndex]
          if (picked) {
            handleAddMention({
              productId: picked.id,
              variantId: picked.defaultVariantId,
              slug: picked.slug,
              label: picked.name,
            })
          }
        }
        return
      }
      if (e.key === "Escape") {
        e.preventDefault()
        setTrigger(null)
        return
      }
    }

    if (e.key === "Escape" && trigger) {
      e.preventDefault()
      setTrigger(null)
      return
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      void handleSubmit()
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void handleSubmit()
      }}
      className={className}
    >
      <div className="relative">
        <Popover
          open={Boolean(trigger)}
          onOpenChange={(open) => {
            if (!open) {
              setTrigger(null)
            }
          }}
        >
          <PopoverTrigger
            nativeButton={false}
            render={
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
              />
            }
          />
          <PopoverContent
            side="top"
            sideOffset={8}
            align="start"
            initialFocus={false}
            className="w-(--anchor-width) gap-0 p-0"
          >
            <Command shouldFilter={false}>
              <CommandList className="max-h-60">
                {trigger?.kind === "slash" ? (
                  filteredSlashActions.length === 0 ? (
                    <CommandEmpty>No matching commands.</CommandEmpty>
                  ) : (
                    <CommandGroup heading="Research actions">
                      {filteredSlashActions.map((action, index) => {
                        const Icon = action.icon
                        return (
                          <CommandItem
                            key={action.command}
                            value={action.command}
                            onMouseEnter={() => setHighlightedIndex(index)}
                            onMouseDown={(event) => {
                              event.preventDefault()
                              handleSelectSlash(action.command)
                            }}
                            data-selected={
                              index === highlightedIndex ? "true" : undefined
                            }
                            className={
                              index === highlightedIndex
                                ? "cursor-pointer bg-accent text-accent-foreground"
                                : "cursor-pointer"
                            }
                            onSelect={() => handleSelectSlash(action.command)}
                          >
                            <Icon className="text-muted-foreground" />
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <span className="font-mono text-xs font-medium">
                                {action.command}
                              </span>
                              <span className="truncate text-xs text-muted-foreground">
                                {action.description}
                              </span>
                            </div>
                          </CommandItem>
                        )
                      })}
                    </CommandGroup>
                  )
                ) : searchResult.isLoading ? (
                  <div className="flex items-center gap-2 px-3 py-3 text-xs text-muted-foreground">
                    <Spinner />
                    <span>Searching catalog...</span>
                  </div>
                ) : mentionItems.length === 0 ? (
                  <CommandEmpty>No matching products found.</CommandEmpty>
                ) : (
                  <CommandGroup heading="Attach catalog product">
                    {mentionItems.map((product, index) => (
                      <CommandItem
                        key={product.id}
                        value={product.id}
                        onMouseEnter={() => setHighlightedIndex(index)}
                        onMouseDown={(event) => {
                          event.preventDefault()
                          handleAddMention({
                            productId: product.id,
                            variantId: product.defaultVariantId,
                            slug: product.slug,
                            label: product.name,
                          })
                        }}
                        data-selected={
                          index === highlightedIndex ? "true" : undefined
                        }
                        className={
                          index === highlightedIndex
                            ? "cursor-pointer bg-accent text-accent-foreground"
                            : "cursor-pointer"
                        }
                        onSelect={() =>
                          handleAddMention({
                            productId: product.id,
                            variantId: product.defaultVariantId,
                            slug: product.slug,
                            label: product.name,
                          })
                        }
                      >
                        <AtSignIcon className="text-muted-foreground" />
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <span className="truncate text-sm font-medium">
                            {product.name}
                          </span>
                          <span className="truncate text-xs text-muted-foreground">
                            {product.slug}
                          </span>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}
              </CommandList>
              <Separator />
              <div className="flex items-center justify-between px-3 py-1.5 text-[11px] text-muted-foreground">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1">
                    <Kbd>↑↓</Kbd> navigate
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Kbd>↵</Kbd> select
                  </span>
                </div>
                <span className="inline-flex items-center gap-1">
                  <Kbd>Esc</Kbd> close
                </span>
              </div>
            </Command>
          </PopoverContent>
        </Popover>

        <InputGroup className="flex-col rounded-2xl border border-border/80 bg-background shadow-xs focus-within:border-ring">
          {mentions.length > 0 ? (
            <InputGroupAddon
              align="block-start"
              className="flex flex-wrap gap-1.5 px-3 pt-2.5 pb-0"
            >
              {mentions.map((item) => (
                <Badge
                  key={item.productId}
                  variant="secondary"
                  className="gap-1 pr-1 font-normal"
                >
                  <AtSignIcon className="size-3 text-muted-foreground" />
                  <span className="max-w-44 truncate">{item.label}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${item.label}`}
                    onClick={() => handleRemoveMention(item.productId)}
                    className="rounded-full p-0.5 text-muted-foreground hover:bg-background/80 hover:text-foreground"
                  >
                    <XIcon className="size-3" />
                  </button>
                </Badge>
              ))}
            </InputGroupAddon>
          ) : null}

          <InputGroupTextarea
            ref={textareaRef}
            value={text}
            placeholder={placeholder}
            aria-label={placeholder}
            rows={2}
            disabled={isPending}
            onChange={(e) => {
              const nextValue = e.target.value
              const cursor = e.target.selectionStart ?? nextValue.length
              setText(nextValue)
              setTrigger(detectTriggerAtCursor(nextValue, cursor))
            }}
            onClick={(e) => {
              const target = e.currentTarget
              setTrigger(
                detectTriggerAtCursor(
                  target.value,
                  target.selectionStart ?? target.value.length
                )
              )
            }}
            onKeyDown={handleKeyDown}
            className="max-h-48 min-h-14 resize-none p-3.5 text-sm"
          />

          <InputGroupAddon
            align="block-end"
            className="flex w-full items-center justify-between gap-2 p-2 pt-0"
          >
            <div className="flex items-center gap-1">
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <InputGroupButton
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="rounded-full"
                      aria-label="Add context or run action"
                    />
                  }
                >
                  <PlusIcon />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" side="top" className="w-60">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Context</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => insertTokenAtCursor("@")}>
                      <AtSignIcon />
                      <span>Mention product (@)</span>
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Quick actions</DropdownMenuLabel>
                    {SLASH_ACTIONS.map((action) => {
                      const Icon = action.icon
                      return (
                        <DropdownMenuItem
                          key={action.command}
                          onClick={() => handleSelectSlash(action.command)}
                        >
                          <Icon />
                          <span>{action.label}</span>
                        </DropdownMenuItem>
                      )
                    })}
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            {isActive && onCancel ? (
              <InputGroupButton
                type="button"
                variant="secondary"
                size="icon-sm"
                className="rounded-full"
                aria-label="Stop research"
                onClick={onCancel}
              >
                <SquareIcon className="fill-current" />
              </InputGroupButton>
            ) : (
              <InputGroupButton
                type="submit"
                variant="default"
                size="icon-sm"
                className="rounded-full"
                aria-label={MESSAGES.common.submit}
                disabled={isPending || !text.trim()}
              >
                {isPending ? <Spinner /> : <ArrowUpIcon />}
              </InputGroupButton>
            )}
          </InputGroupAddon>
        </InputGroup>
      </div>
    </form>
  )
}
