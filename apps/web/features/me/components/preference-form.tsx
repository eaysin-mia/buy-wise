"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import type { ImportanceLevel, PremiumPreference } from "@buywise/dtos"
import type { BrandDto } from "@buywise/dtos/catalog"
import type { UserPreferenceDto } from "@buywise/dtos/me"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@workspace/ui/components/command"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { Spinner } from "@workspace/ui/components/spinner"
import { Switch } from "@workspace/ui/components/switch"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { CheckIcon, PlusIcon, XIcon } from "lucide-react"

import { EmptyState, ErrorState } from "@/components/state-feedback"
import { APP_ROUTES } from "@/constants/app-routes"
import { WebPushStatusBanner } from "@/features/alerts/components/web-push-status-banner"
import { useBrands } from "@/features/catalog/hooks/queries"
import { useUpsertPreferences } from "@/features/me/hooks/mutations"
import { usePreferences } from "@/features/me/hooks/queries"
import { ApiError } from "@/lib/api-errors"

const NONE_VALUE = "__none__"

const IMPORTANCE_OPTIONS: ReadonlyArray<{
  readonly value: ImportanceLevel
  readonly label: string
}> = [
    { value: "LOW", label: "Low" },
    { value: "MEDIUM", label: "Medium" },
    { value: "HIGH", label: "High" },
  ]

const PREMIUM_ITEMS: Record<string, string> = {
  [NONE_VALUE]: "No preference",
  AVOID: "Avoid premium pricing",
  NEUTRAL: "Neutral",
  WILLING_IF_WORTH: "Willing if worth it",
}

const COUNTRY_ITEMS: Record<string, string> = {
  [NONE_VALUE]: "No preference",
  BD: "Bangladesh (BD)",
  US: "United States (US)",
}

const CURRENCY_ITEMS: Record<string, string> = {
  [NONE_VALUE]: "No preference",
  BDT: "BDT (৳)",
  USD: "USD ($)",
}

const LOCALE_ITEMS: Record<string, string> = {
  [NONE_VALUE]: "No preference",
  en: "English (en)",
  bn: "বাংলা (bn)",
  "en-BD": "English — Bangladesh (en-BD)",
}

interface PreferenceFormState {
  readonly country: string
  readonly currency: string
  readonly locale: string
  readonly budgetSensitivity: ImportanceLevel | null
  readonly longevityPreference: ImportanceLevel | null
  readonly repairabilityImportance: ImportanceLevel | null
  readonly warrantyImportance: ImportanceLevel | null
  readonly localSellerPreference: ImportanceLevel | null
  readonly premiumPreference: PremiumPreference | null
  readonly preferredBrandIds: readonly string[]
  readonly avoidedBrandIds: readonly string[]
  readonly emailEnabled: boolean
  readonly webPushEnabled: boolean
  readonly inAppEnabled: boolean
}

function fromPreferenceDto(d: UserPreferenceDto): PreferenceFormState {
  return {
    country: d.country ?? "",
    currency: d.currency ?? "",
    locale: d.locale ?? "",
    budgetSensitivity: d.budgetSensitivity,
    longevityPreference: d.longevityPreference,
    repairabilityImportance: d.repairabilityImportance,
    warrantyImportance: d.warrantyImportance,
    localSellerPreference: d.localSellerPreference,
    premiumPreference: d.premiumPreference,
    preferredBrandIds: d.preferredBrandIds,
    avoidedBrandIds: d.avoidedBrandIds,
    emailEnabled: d.notifications.email,
    webPushEnabled: d.notifications.webPush,
    inAppEnabled: d.notifications.inApp,
  }
}

function serializeState(s: PreferenceFormState): string {
  return JSON.stringify({
    ...s,
    preferredBrandIds: [...s.preferredBrandIds].sort(),
    avoidedBrandIds: [...s.avoidedBrandIds].sort(),
  })
}

interface ImportanceToggleFieldProps {
  readonly label: string
  readonly description?: string
  readonly value: ImportanceLevel | null
  readonly onChange: (value: ImportanceLevel | null) => void
}

function ImportanceToggleField({
  label,
  description,
  value,
  onChange,
}: ImportanceToggleFieldProps) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <ToggleGroup
        value={value ? [value] : []}
        onValueChange={(next) =>
          onChange((next[0] as ImportanceLevel | undefined) ?? null)
        }
      >
        {IMPORTANCE_OPTIONS.map((opt) => (
          <ToggleGroupItem key={opt.value} value={opt.value}>
            {opt.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Field>
  )
}

interface BrandPickerFieldProps {
  readonly label: string
  readonly description: string
  readonly selectedIds: readonly string[]
  readonly brands: readonly BrandDto[]
  readonly brandsMap: ReadonlyMap<string, BrandDto>
  readonly isLoading: boolean
  readonly hasError: boolean
  readonly onToggle: (brandId: string) => void
}

function BrandPickerField({
  label,
  description,
  selectedIds,
  brands,
  brandsMap,
  isLoading,
  hasError,
  onToggle,
}: BrandPickerFieldProps) {
  const [open, setOpen] = useState(false)

  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <FieldDescription>{description}</FieldDescription>
      <div className="flex flex-wrap items-center gap-2">
        {selectedIds.map((id) => {
          const brandName = brandsMap.get(id)?.name ?? "Saved brand"
          return (
            <Badge key={id} variant="secondary" className="gap-1 pr-1">
              <span>{brandName}</span>
              <button
                type="button"
                aria-label={`Remove ${brandName}`}
                className="rounded-full p-0.5 text-muted-foreground transition-colors hover:text-foreground"
                onClick={() => onToggle(id)}
              >
                <XIcon className="size-3" aria-hidden="true" />
              </button>
            </Badge>
          )
        })}
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isLoading || hasError || selectedIds.length >= 50}
              />
            }
          >
            <PlusIcon data-icon="inline-start" aria-hidden="true" />
            <span>{isLoading ? "Loading brands..." : "Select brands"}</span>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64 p-0">
            <Command>
              <CommandInput placeholder="Search brands..." />
              <CommandList>
                <CommandEmpty>No matching brands.</CommandEmpty>
                <CommandGroup>
                  {brands.map((brand) => {
                    const isSelected = selectedIds.includes(brand.id)
                    return (
                      <CommandItem
                        key={brand.id}
                        value={`${brand.name} ${brand.slug} ${brand.id}`}
                        onSelect={() => onToggle(brand.id)}
                      >
                        <CheckIcon
                          className={isSelected ? "opacity-100" : "opacity-0"}
                          aria-hidden="true"
                        />
                        <span>{brand.name}</span>
                      </CommandItem>
                    )
                  })}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>
      {hasError ? (
        <p className="text-xs text-muted-foreground">
          Could not load brand catalog.
        </p>
      ) : null}
    </Field>
  )
}

export function PreferenceForm() {
  const prefsQuery = usePreferences()
  const brandsQuery = useBrands({ limit: 100 })
  const saveMutation = useUpsertPreferences()

  const [country, setCountry] = useState<string>("")
  const [currency, setCurrency] = useState<string>("")
  const [locale, setLocale] = useState<string>("")
  const [budgetSensitivity, setBudgetSensitivity] =
    useState<ImportanceLevel | null>(null)
  const [longevityPreference, setLongevityPreference] =
    useState<ImportanceLevel | null>(null)
  const [repairabilityImportance, setRepairabilityImportance] =
    useState<ImportanceLevel | null>(null)
  const [warrantyImportance, setWarrantyImportance] =
    useState<ImportanceLevel | null>(null)
  const [localSellerPreference, setLocalSellerPreference] =
    useState<ImportanceLevel | null>(null)
  const [premiumPreference, setPremiumPreference] =
    useState<PremiumPreference | null>(null)
  const [preferredBrandIds, setPreferredBrandIds] = useState<readonly string[]>(
    []
  )
  const [avoidedBrandIds, setAvoidedBrandIds] = useState<readonly string[]>([])
  const [emailEnabled, setEmailEnabled] = useState(true)
  const [webPushEnabled, setWebPushEnabled] = useState(false)
  const [inAppEnabled, setInAppEnabled] = useState(true)

  useEffect(() => {
    const d = prefsQuery.data
    if (!d) return
    const next = fromPreferenceDto(d)
    setCountry(next.country)
    setCurrency(next.currency)
    setLocale(next.locale)
    setBudgetSensitivity(next.budgetSensitivity)
    setLongevityPreference(next.longevityPreference)
    setRepairabilityImportance(next.repairabilityImportance)
    setWarrantyImportance(next.warrantyImportance)
    setLocalSellerPreference(next.localSellerPreference)
    setPremiumPreference(next.premiumPreference)
    setPreferredBrandIds(next.preferredBrandIds)
    setAvoidedBrandIds(next.avoidedBrandIds)
    setEmailEnabled(next.emailEnabled)
    setWebPushEnabled(next.webPushEnabled)
    setInAppEnabled(next.inAppEnabled)
  }, [prefsQuery.data])

  const rawBrands = useMemo(
    () => brandsQuery.data?.items ?? [],
    [brandsQuery.data]
  )
  const brandsMap = useMemo(
    () => new Map(rawBrands.map((b) => [b.id, b])),
    [rawBrands]
  )
  const brands = useMemo(() => {
    const selectedSet = new Set([...preferredBrandIds, ...avoidedBrandIds])
    const byKey = new Map<string, BrandDto>()
    for (const brand of rawBrands) {
      const key = (brand.normalizedName || brand.name).trim().toLowerCase()
      const existing = byKey.get(key)
      if (!existing || (!selectedSet.has(existing.id) && selectedSet.has(brand.id))) {
        byKey.set(key, brand)
      }
    }
    return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [rawBrands, preferredBrandIds, avoidedBrandIds])

  const currentSnapshot = useMemo(
    () =>
      serializeState({
        country,
        currency,
        locale,
        budgetSensitivity,
        longevityPreference,
        repairabilityImportance,
        warrantyImportance,
        localSellerPreference,
        premiumPreference,
        preferredBrandIds,
        avoidedBrandIds,
        emailEnabled,
        webPushEnabled,
        inAppEnabled,
      }),
    [
      country,
      currency,
      locale,
      budgetSensitivity,
      longevityPreference,
      repairabilityImportance,
      warrantyImportance,
      localSellerPreference,
      premiumPreference,
      preferredBrandIds,
      avoidedBrandIds,
      emailEnabled,
      webPushEnabled,
      inAppEnabled,
    ]
  )

  const serverSnapshot = useMemo(
    () =>
      prefsQuery.data
        ? serializeState(fromPreferenceDto(prefsQuery.data))
        : null,
    [prefsQuery.data]
  )

  const isDirty = serverSnapshot !== null && currentSnapshot !== serverSnapshot

  const clearSaveFeedback = () => {
    if (saveMutation.isSuccess || saveMutation.isError) {
      saveMutation.reset()
    }
  }

  const togglePreferredBrand = (brandId: string) => {
    clearSaveFeedback()
    if (preferredBrandIds.includes(brandId)) {
      setPreferredBrandIds(preferredBrandIds.filter((id) => id !== brandId))
      return
    }
    setPreferredBrandIds([...preferredBrandIds, brandId])
    setAvoidedBrandIds(avoidedBrandIds.filter((id) => id !== brandId))
  }

  const toggleAvoidedBrand = (brandId: string) => {
    clearSaveFeedback()
    if (avoidedBrandIds.includes(brandId)) {
      setAvoidedBrandIds(avoidedBrandIds.filter((id) => id !== brandId))
      return
    }
    setAvoidedBrandIds([...avoidedBrandIds, brandId])
    setPreferredBrandIds(preferredBrandIds.filter((id) => id !== brandId))
  }

  if (prefsQuery.isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    )
  }

  if (prefsQuery.error) {
    const isAuthError =
      prefsQuery.error instanceof ApiError &&
      (prefsQuery.error.statusCode === 401 ||
        prefsQuery.error.statusCode === 403)
    return (
      <div className="mx-auto w-full max-w-3xl">
        {isAuthError ? (
          <EmptyState
            title="Sign in to manage preferences"
            description="Preferences require a registered account."
            action={
              <Button
                size="sm"
                render={<Link href={APP_ROUTES.SIGN_IN} />}
                nativeButton={false}
              >
                Sign in
              </Button>
            }
          />
        ) : (
          <ErrorState
            error={prefsQuery.error}
            isRetrying={prefsQuery.isFetching}
            onRetry={() => {
              void prefsQuery.refetch()
            }}
          />
        )}
      </div>
    )
  }

  return (
    <form
      className="mx-auto flex w-full max-w-3xl flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        saveMutation.mutate({
          country: country || null,
          currency: currency || null,
          locale: locale || null,
          budgetSensitivity,
          longevityPreference,
          repairabilityImportance,
          warrantyImportance,
          localSellerPreference,
          premiumPreference,
          preferredBrandIds: [...preferredBrandIds],
          avoidedBrandIds: [...avoidedBrandIds],
          notifications: {
            email: emailEnabled,
            webPush: webPushEnabled,
            inApp: inAppEnabled,
          },
        })
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle>Market & language</CardTitle>
          <CardDescription>
            Set default region, currency, and language for research and prices.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field>
                <FieldLabel>Country</FieldLabel>
                <Select
                  items={COUNTRY_ITEMS}
                  value={country || NONE_VALUE}
                  onValueChange={(v) => {
                    clearSaveFeedback()
                    setCountry(!v || v === NONE_VALUE ? "" : v)
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="No preference" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value={NONE_VALUE}>No preference</SelectItem>
                      <SelectItem value="BD">Bangladesh (BD)</SelectItem>
                      <SelectItem value="US">United States (US)</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel>Currency</FieldLabel>
                <Select
                  items={CURRENCY_ITEMS}
                  value={currency || NONE_VALUE}
                  onValueChange={(v) => {
                    clearSaveFeedback()
                    setCurrency(!v || v === NONE_VALUE ? "" : v)
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="No preference" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value={NONE_VALUE}>No preference</SelectItem>
                      <SelectItem value="BDT">BDT (৳)</SelectItem>
                      <SelectItem value="USD">USD ($)</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel>Locale</FieldLabel>
                <Select
                  items={LOCALE_ITEMS}
                  value={locale || NONE_VALUE}
                  onValueChange={(v) => {
                    clearSaveFeedback()
                    setLocale(!v || v === NONE_VALUE ? "" : v)
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="No preference" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value={NONE_VALUE}>No preference</SelectItem>
                      <SelectItem value="en">English (en)</SelectItem>
                      <SelectItem value="bn">বাংলা (bn)</SelectItem>
                      <SelectItem value="en-BD">
                        English — Bangladesh (en-BD)
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Buying priorities</CardTitle>
          <CardDescription>
            Tailor research trade-offs, verdicts, and brand recommendations.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <ImportanceToggleField
                label="Budget sensitivity"
                description="Prioritize value-for-money and lower total cost."
                value={budgetSensitivity}
                onChange={(v) => {
                  clearSaveFeedback()
                  setBudgetSensitivity(v)
                }}
              />
              <ImportanceToggleField
                label="Longevity importance"
                description="Favor durable builds and long software support."
                value={longevityPreference}
                onChange={(v) => {
                  clearSaveFeedback()
                  setLongevityPreference(v)
                }}
              />
              <ImportanceToggleField
                label="Repairability importance"
                description="Weight modular parts and ease of service."
                value={repairabilityImportance}
                onChange={(v) => {
                  clearSaveFeedback()
                  setRepairabilityImportance(v)
                }}
              />
              <ImportanceToggleField
                label="Warranty importance"
                description="Prefer official coverage and reliable claims."
                value={warrantyImportance}
                onChange={(v) => {
                  clearSaveFeedback()
                  setWarrantyImportance(v)
                }}
              />
              <ImportanceToggleField
                label="Local seller preference"
                description="Favor authorized or local sellers over imports."
                value={localSellerPreference}
                onChange={(v) => {
                  clearSaveFeedback()
                  setLocalSellerPreference(v)
                }}
              />
            </div>

            <Field>
              <FieldLabel>Premium pricing stance</FieldLabel>
              <Select
                items={PREMIUM_ITEMS}
                value={premiumPreference ?? NONE_VALUE}
                onValueChange={(v) => {
                  clearSaveFeedback()
                  setPremiumPreference(
                    !v || v === NONE_VALUE ? null : (v as PremiumPreference)
                  )
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="No preference" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={NONE_VALUE}>No preference</SelectItem>
                    <SelectItem value="AVOID">Avoid premium pricing</SelectItem>
                    <SelectItem value="NEUTRAL">Neutral</SelectItem>
                    <SelectItem value="WILLING_IF_WORTH">
                      Willing if worth it
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <BrandPickerField
                label="Preferred brands"
                description="Boost recommendations from brands you trust."
                selectedIds={preferredBrandIds}
                brands={brands}
                brandsMap={brandsMap}
                isLoading={brandsQuery.isLoading}
                hasError={Boolean(brandsQuery.error)}
                onToggle={togglePreferredBrand}
              />
              <BrandPickerField
                label="Avoided brands"
                description="Exclude or flag brands you prefer to skip."
                selectedIds={avoidedBrandIds}
                brands={brands}
                brandsMap={brandsMap}
                isLoading={brandsQuery.isLoading}
                hasError={Boolean(brandsQuery.error)}
                onToggle={toggleAvoidedBrand}
              />
            </div>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Notification channels</CardTitle>
          <CardDescription>
            Choose how triggered price alerts are delivered.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field orientation="horizontal">
              <div className="flex flex-1 flex-col gap-0.5">
                <FieldLabel htmlFor="notif-inapp">In-app inbox</FieldLabel>
                <FieldDescription>
                  Show alerts in your BuyWise notifications inbox.
                </FieldDescription>
              </div>
              <Switch
                id="notif-inapp"
                checked={inAppEnabled}
                onCheckedChange={(checked) => {
                  clearSaveFeedback()
                  setInAppEnabled(checked)
                }}
              />
            </Field>
            <Field orientation="horizontal">
              <div className="flex flex-1 flex-col gap-0.5">
                <FieldLabel htmlFor="notif-email">Email alerts</FieldLabel>
                <FieldDescription>
                  Send price drop and back-in-stock emails.
                </FieldDescription>
              </div>
              <Switch
                id="notif-email"
                checked={emailEnabled}
                onCheckedChange={(checked) => {
                  clearSaveFeedback()
                  setEmailEnabled(checked)
                }}
              />
            </Field>
            <Field orientation="horizontal">
              <div className="flex flex-1 flex-col gap-0.5">
                <FieldLabel htmlFor="notif-push">Web push</FieldLabel>
                <FieldDescription>
                  Send browser push notifications on subscribed devices.
                </FieldDescription>
              </div>
              <Switch
                id="notif-push"
                checked={webPushEnabled}
                onCheckedChange={(checked) => {
                  clearSaveFeedback()
                  setWebPushEnabled(checked)
                }}
              />
            </Field>
            {webPushEnabled ? <WebPushStatusBanner compact /> : null}
          </FieldGroup>
        </CardContent>
        <CardFooter className="justify-between gap-2">
          {saveMutation.isSuccess && !isDirty ? (
            <span className="text-xs text-muted-foreground">
              Preferences saved.
            </span>
          ) : saveMutation.error ? (
            <span className="text-xs text-destructive">
              Failed to save preferences.
            </span>
          ) : (
            <span />
          )}
          <Button type="submit" disabled={!isDirty || saveMutation.isPending}>
            {saveMutation.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : null}
            <span>Save preferences</span>
          </Button>
        </CardFooter>
      </Card>
    </form>
  )
}
