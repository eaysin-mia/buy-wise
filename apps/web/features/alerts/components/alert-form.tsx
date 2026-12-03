"use client"

import { useState } from "react"
import type {
  AlertMode,
  AlertType,
  NotificationChannel,
  PriceBasis,
} from "@buywise/dtos"
import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Spinner } from "@workspace/ui/components/spinner"

import { ErrorState } from "@/components/state-feedback"
import { useCreatePriceAlert } from "@/features/alerts/hooks/mutations"
import { createResearchIdempotencyKey } from "@/features/research/utils/research.utils"

const ALERT_TYPE_ITEMS: Record<AlertType, string> = {
  TARGET_PRICE: "Target price",
  PERCENT_DROP: "Percent drop",
  BACK_IN_STOCK: "Back in stock",
}

const BASIS_ITEMS: Record<PriceBasis, string> = {
  ITEM_PRICE: "Item price",
  ESTIMATED_TOTAL: "Estimated total (with shipping)",
}

const MODE_ITEMS: Record<AlertMode, string> = {
  ONCE: "Trigger once",
  REPEATING: "Repeating (with cooldown)",
}

export interface AlertFormProps {
  readonly variantId: string
  readonly country?: string
  readonly currency?: string
  readonly onCreated?: () => void
}

export function AlertForm({
  variantId,
  country = "BD",
  currency = "BDT",
  onCreated,
}: AlertFormProps) {
  const createMutation = useCreatePriceAlert()
  const [type, setType] = useState<AlertType>("TARGET_PRICE")
  const [basis, setBasis] = useState<PriceBasis>("ITEM_PRICE")
  const [mode, setMode] = useState<AlertMode>("ONCE")
  const [targetMajor, setTargetMajor] = useState("")
  const [percentDrop, setPercentDrop] = useState("10")
  const [cooldownHours, setCooldownHours] = useState("24")
  const [useInApp, setUseInApp] = useState(true)
  const [useEmail, setUseEmail] = useState(true)
  const [useWebPush, setUseWebPush] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const channels: NotificationChannel[] = []
    if (useInApp) channels.push("IN_APP")
    if (useEmail) channels.push("EMAIL")
    if (useWebPush) channels.push("WEB_PUSH")
    if (channels.length === 0) channels.push("IN_APP")

    const exponent = currency.toUpperCase() === "BDT" ? 2 : 2
    const targetMinor =
      type === "TARGET_PRICE"
        ? Math.round(Number(targetMajor) * 10 ** exponent)
        : undefined

    createMutation.mutate(
      {
        input: {
          variantId,
          country,
          currency,
          type,
          basis,
          targetPriceMinor: targetMinor,
          percentDrop:
            type === "PERCENT_DROP" ? Number(percentDrop) : undefined,
          sellerIds: [],
          conditions: ["NEW"],
          mode,
          cooldownHours: Number(cooldownHours) || 24,
          channels,
        },
        idempotencyKey: createResearchIdempotencyKey(),
      },
      {
        onSuccess: () => {
          onCreated?.()
        },
      }
    )
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => void handleSubmit(e)}
    >
      <FieldGroup>
        <Field>
          <FieldLabel>Alert type</FieldLabel>
          <Select
            items={ALERT_TYPE_ITEMS}
            value={type}
            onValueChange={(v) => setType((v as AlertType) ?? "TARGET_PRICE")}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="TARGET_PRICE">Target price</SelectItem>
                <SelectItem value="PERCENT_DROP">Percent drop</SelectItem>
                <SelectItem value="BACK_IN_STOCK">Back in stock</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>

        {type === "TARGET_PRICE" ? (
          <Field>
            <FieldLabel htmlFor="alert-target">
              Target price ({currency})
            </FieldLabel>
            <Input
              id="alert-target"
              type="number"
              min="1"
              step="1"
              required
              value={targetMajor}
              onChange={(e) => setTargetMajor(e.target.value)}
              placeholder="e.g. 12000"
            />
          </Field>
        ) : null}

        {type === "PERCENT_DROP" ? (
          <Field>
            <FieldLabel htmlFor="alert-percent">Drop percentage (%)</FieldLabel>
            <Input
              id="alert-percent"
              type="number"
              min="1"
              max="95"
              required
              value={percentDrop}
              onChange={(e) => setPercentDrop(e.target.value)}
            />
            <FieldDescription>
              Measured against the active lowest price at creation time.
            </FieldDescription>
          </Field>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel>Price basis</FieldLabel>
            <Select
              items={BASIS_ITEMS}
              value={basis}
              onValueChange={(v) => setBasis((v as PriceBasis) ?? "ITEM_PRICE")}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ITEM_PRICE">Item price</SelectItem>
                  <SelectItem value="ESTIMATED_TOTAL">
                    Estimated total (with shipping)
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel>Frequency</FieldLabel>
            <Select
              items={MODE_ITEMS}
              value={mode}
              onValueChange={(v) => setMode((v as AlertMode) ?? "ONCE")}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ONCE">Trigger once</SelectItem>
                  <SelectItem value="REPEATING">
                    Repeating (with cooldown)
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </div>

        {mode === "REPEATING" ? (
          <Field>
            <FieldLabel htmlFor="alert-cooldown">Cooldown (hours)</FieldLabel>
            <Input
              id="alert-cooldown"
              type="number"
              min="1"
              max="720"
              value={cooldownHours}
              onChange={(e) => setCooldownHours(e.target.value)}
            />
          </Field>
        ) : null}

        <Field>
          <FieldLabel>Delivery channels</FieldLabel>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={useInApp}
                onCheckedChange={(v) => setUseInApp(Boolean(v))}
              />
              <span>In-app inbox</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={useEmail}
                onCheckedChange={(v) => setUseEmail(Boolean(v))}
              />
              <span>Email</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={useWebPush}
                onCheckedChange={(v) => setUseWebPush(Boolean(v))}
              />
              <span>Web push</span>
            </label>
          </div>
        </Field>
      </FieldGroup>

      {createMutation.error ? (
        <ErrorState error={createMutation.error} />
      ) : null}

      <div className="flex justify-end">
        <Button type="submit" disabled={createMutation.isPending}>
          {createMutation.isPending ? (
            <Spinner data-icon="inline-start" />
          ) : null}
          <span>Create alert</span>
        </Button>
      </div>
    </form>
  )
}
