"use client"

import { useState } from "react"
import type { QueryInputType } from "@buywise/dtos/research"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@workspace/ui/components/command"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@workspace/ui/components/input-group"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import { Spinner } from "@workspace/ui/components/spinner"
import { AtSignIcon, SendIcon, SlashIcon, XIcon } from "lucide-react"

import { MESSAGES } from "@/constants/messages"
import { useSearchProducts } from "@/features/catalog/hooks/queries"

export type ResearchSlashCommand =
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
}> = [
  {
    command: "/compare",
    label: "Compare variants",
    description: "Open side-by-side comparison for attached items",
  },
  {
    command: "/alternatives",
    label: "Find alternatives",
    description: "Explore cheaper, similar, or upgrade products",
  },
  {
    command: "/prices",
    label: "Check prices",
    description: "Inspect current seller offers and 90d price status",
  },
  {
    command: "/specs",
    label: "View specs",
    description: "Inspect normalized specifications and conflicts",
  },
  {
    command: "/reviews",
    label: "Review intelligence",
    description: "Focus research on recurring issues and pros/concerns",
  },
  {
    command: "/refresh",
    label: "Refresh data",
    description: "Queue fresh seller/price checks for a product",
  },
  {
    command: "/url",
    label: "Paste product URL",
    description: "Resolve or ingest a supported store product page",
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

export interface ResearchComposerProps {
  readonly placeholder?: string
  readonly isPending?: boolean
  readonly initialMentions?: readonly AttachedProductMention[]
  readonly onSubmit: (payload: {
    readonly rawInput: string
    readonly inputType: QueryInputType
    readonly productIds: string[]
    readonly variantIds: string[]
  }) => void | Promise<void>
  readonly onSlashAction?: (
    command: ResearchSlashCommand,
    mentions: readonly AttachedProductMention[]
  ) => void
  readonly className?: string
}

export function ResearchComposer({
  placeholder = MESSAGES.research.composerPlaceholder,
  isPending = false,
  initialMentions = [],
  onSubmit,
  onSlashAction,
  className,
}: ResearchComposerProps) {
  const [text, setText] = useState("")
  const [mentions, setMentions] =
    useState<readonly AttachedProductMention[]>(initialMentions)
  const [mentionOpen, setMentionOpen] = useState(false)
  const [slashOpen, setSlashOpen] = useState(false)
  const [mentionQuery, setMentionQuery] = useState("")

  const searchResult = useSearchProducts(
    { q: mentionQuery.trim() || undefined, limit: 8 },
    mentionOpen
  )

  const handleAddMention = (item: AttachedProductMention) => {
    setMentions((prev) =>
      prev.some((m) => m.productId === item.productId)
        ? prev
        : [...prev, item].slice(0, 5)
    )
    setMentionOpen(false)
  }

  const handleRemoveMention = (productId: string) => {
    setMentions((prev) => prev.filter((m) => m.productId !== productId))
  }

  const handleSelectSlash = (command: ResearchSlashCommand) => {
    setSlashOpen(false)
    if (onSlashAction) {
      onSlashAction(command, mentions)
      return
    }
    setText((prev) => (prev.trim() ? prev : `${command} `))
  }

  const handleSubmit = async () => {
    const trimmed = text.trim()
    if (!trimmed || isPending) {
      return
    }
    const matchedSlash = SLASH_ACTIONS.find((a) =>
      trimmed.startsWith(`${a.command}`)
    )
    if (matchedSlash && onSlashAction && trimmed === matchedSlash.command) {
      onSlashAction(matchedSlash.command, mentions)
      return
    }

    await onSubmit({
      rawInput: trimmed,
      inputType: detectQueryInputType(trimmed),
      productIds: mentions.map((m) => m.productId),
      variantIds: mentions
        .map((m) => m.variantId)
        .filter((id): id is string => Boolean(id)),
    })
    setText("")
  }

  return (
    <div className={className}>
      <div className="flex flex-col gap-2">
        {mentions.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {mentions.map((mention) => (
              <Badge
                key={mention.productId}
                variant="secondary"
                className="gap-1 py-1 pr-1 pl-2.5"
              >
                <span className="max-w-44 truncate">@{mention.label}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-6"
                  aria-label={`Remove ${mention.label}`}
                  onClick={() => handleRemoveMention(mention.productId)}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </Badge>
            ))}
          </div>
        ) : null}

        <InputGroup className="flex-col items-stretch">
          <InputGroupTextarea
            value={text}
            rows={2}
            placeholder={placeholder}
            disabled={isPending}
            onChange={(e) => {
              const next = e.target.value
              setText(next)
              if (next.endsWith("@")) {
                setMentionOpen(true)
              } else if (next === "/") {
                setSlashOpen(true)
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault()
                void handleSubmit()
              }
            }}
          />
          <InputGroupAddon
            align="block-end"
            className="justify-between border-t"
          >
            <div className="flex items-center gap-1">
              <Popover open={mentionOpen} onOpenChange={setMentionOpen}>
                <PopoverTrigger
                  render={
                    <InputGroupButton
                      type="button"
                      size="sm"
                      className="min-h-11 min-w-11"
                      aria-label="Mention product"
                    >
                      <AtSignIcon data-icon="inline-start" aria-hidden="true" />
                      <span>Mention</span>
                    </InputGroupButton>
                  }
                />
                <PopoverContent className="w-72 p-0" align="start">
                  <Command>
                    <CommandInput
                      placeholder="Search catalog products…"
                      value={mentionQuery}
                      onValueChange={setMentionQuery}
                    />
                    <CommandList>
                      <CommandEmpty>No matching products.</CommandEmpty>
                      <CommandGroup heading="Catalog">
                        {(searchResult.data?.items ?? []).map((product) => (
                          <CommandItem
                            key={product.id}
                            value={product.name}
                            onSelect={() =>
                              handleAddMention({
                                productId: product.id,
                                variantId: product.defaultVariantId,
                                slug: product.slug,
                                label: product.name,
                              })
                            }
                          >
                            <span className="truncate">{product.name}</span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>

              <Popover open={slashOpen} onOpenChange={setSlashOpen}>
                <PopoverTrigger
                  render={
                    <InputGroupButton
                      type="button"
                      size="sm"
                      className="min-h-11 min-w-11"
                      aria-label="Slash actions"
                    >
                      <SlashIcon data-icon="inline-start" aria-hidden="true" />
                      <span>Actions</span>
                    </InputGroupButton>
                  }
                />
                <PopoverContent className="w-80 p-0" align="start">
                  <Command>
                    <CommandList>
                      <CommandGroup heading="Deterministic actions">
                        {SLASH_ACTIONS.map((action) => (
                          <CommandItem
                            key={action.command}
                            value={action.command}
                            onSelect={() => handleSelectSlash(action.command)}
                          >
                            <div className="flex flex-col gap-0.5">
                              <span className="font-medium">
                                {action.command} — {action.label}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {action.description}
                              </span>
                            </div>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            <Button
              type="button"
              size="sm"
              className="min-h-11 px-4"
              disabled={isPending || !text.trim()}
              onClick={() => void handleSubmit()}
            >
              {isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <SendIcon data-icon="inline-start" aria-hidden="true" />
              )}
              <span>{MESSAGES.common.submit}</span>
            </Button>
          </InputGroupAddon>
        </InputGroup>
      </div>
    </div>
  )
}
