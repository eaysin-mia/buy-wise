"use client"

import * as React from "react"

import {
  Field,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@workspace/ui/components/field"
import {
  RadioGroup,
  RadioGroupItem,
} from "@workspace/ui/components/radio-group"
import { cn } from "cn"

export type ThemeOption = "system" | "light" | "dark"

export interface ThemeSelectorProps {
  value?: string
  onValueChange?: (value: string) => void
  themes?: string[]
  disabled?: boolean
  label?: string
  labels?: Partial<Record<ThemeOption, string>>
  className?: string
}

const DEFAULT_THEMES: ThemeOption[] = ["system", "light", "dark"]

const DEFAULT_LABELS: Record<ThemeOption, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
}

export function ThemeSelector({
  value,
  onValueChange,
  themes = DEFAULT_THEMES,
  disabled = false,
  label = "Theme",
  labels,
  className,
}: ThemeSelectorProps) {
  const idPrefix = React.useId()
  const availableThemes = DEFAULT_THEMES.filter((t) => themes.includes(t))

  return (
    <FieldSet className={cn("gap-3", className)} disabled={disabled}>
      <FieldLegend variant="label" className="mb-0 text-sm font-medium">
        {label}
      </FieldLegend>
      <RadioGroup
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        className="grid max-w-lg grid-cols-3 gap-4"
      >
        {availableThemes.map((item) => {
          const id = `${idPrefix}-${item}`
          const itemLabel = labels?.[item] ?? DEFAULT_LABELS[item]

          return (
            <Field key={item} className="w-full">
              <FieldLabel
                htmlFor={id}
                className="w-full cursor-pointer flex-col items-start gap-2 has-data-checked:bg-transparent dark:has-data-checked:bg-transparent"
              >
                <RadioGroupItem value={item} id={id} className="peer sr-only" />
                <span className="relative block aspect-88/70 w-full overflow-hidden rounded-lg border border-border/60 shadow-xs transition-all not-peer-data-checked:opacity-85 peer-data-checked:border-transparent peer-data-checked:ring-2 peer-data-checked:ring-primary peer-data-checked:ring-offset-2 peer-data-checked:ring-offset-card peer-data-disabled:cursor-not-allowed peer-data-disabled:opacity-64 hover:not-peer-data-checked:opacity-100">
                  {themePreviews[item]}
                </span>
                <span className="text-sm font-medium text-foreground not-peer-data-checked:text-muted-foreground">
                  {itemLabel}
                </span>
              </FieldLabel>
            </Field>
          )
        })}
      </RadioGroup>
    </FieldSet>
  )
}

const themePreviews = {
  dark: (
    <svg
      aria-hidden
      className="size-full"
      fill="none"
      viewBox="0 0 88 70"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path className="fill-neutral-900" d="M0 0h88v70H0z" />
      <path
        className="fill-neutral-800 shadow-sm"
        d="M10 12a4 4 0 0 1 4-4h74v62H10V12Z"
      />
      <circle className="fill-neutral-600" cx="28" cy="26" r="8" />
      <rect
        className="fill-neutral-700"
        height="4"
        rx="2"
        width="58"
        x="20"
        y="42"
      />
      <rect
        className="fill-neutral-700"
        height="4"
        rx="2"
        width="58"
        x="20"
        y="49"
      />
      <rect
        className="fill-neutral-700"
        height="4"
        rx="2"
        width="29"
        x="20"
        y="56"
      />
    </svg>
  ),
  light: (
    <svg
      aria-hidden
      className="size-full"
      fill="none"
      viewBox="0 0 88 70"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path className="fill-neutral-200" d="M0 0h88v70H0z" />
      <path
        className="fill-white shadow-sm"
        d="M10 12a4 4 0 0 1 4-4h74v62H10V12Z"
      />
      <circle className="fill-neutral-300" cx="28" cy="26" r="8" />
      <rect
        className="fill-neutral-200"
        height="4"
        rx="2"
        width="58"
        x="20"
        y="42"
      />
      <rect
        className="fill-neutral-200"
        height="4"
        rx="2"
        width="58"
        x="20"
        y="49"
      />
      <rect
        className="fill-neutral-200"
        height="4"
        rx="2"
        width="29"
        x="20"
        y="56"
      />
    </svg>
  ),
  system: (
    <svg
      aria-hidden
      className="size-full"
      fill="none"
      viewBox="0 0 88 70"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path className="fill-neutral-200" d="M0 0h44v70H0z" />
      <path className="fill-neutral-900" d="M44 0h44v70H44z" />
      <path
        className="fill-white shadow-sm"
        d="M10 12a4 4 0 0 1 4-4h30v62H10V12Z"
      />
      <circle className="fill-neutral-300" cx="28" cy="26" r="8" />
      <path
        className="fill-neutral-200"
        d="M20 44a2 2 0 0 1 2-2h22v4H22a2 2 0 0 1-2-2ZM20 51a2 2 0 0 1 2-2h22v4H22a2 2 0 0 1-2-2ZM20 58a2 2 0 0 1 2-2h22v4H22a2 2 0 0 1-2-2Z"
      />
      <path
        className="fill-neutral-800 shadow-sm"
        d="M54 12a4 4 0 0 1 4-4h30v62H54V12Z"
      />
      <circle className="fill-neutral-600" cx="72" cy="26" r="8" />
      <path
        className="fill-neutral-700"
        d="M64 44a2 2 0 0 1 2-2h22v4H66a2 2 0 0 1-2-2ZM64 51a2 2 0 0 1 2-2h22v4H66a2 2 0 0 1-2-2ZM64 58a2 2 0 0 1 2-2h22v4H66a2 2 0 0 1-2-2Z"
      />
    </svg>
  ),
} as const
