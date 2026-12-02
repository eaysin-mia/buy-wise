"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import type { ImportanceLevel, PremiumPreference } from "@buywise/dtos"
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
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field"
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

import { EmptyState, ErrorState } from "@/components/state-feedback"
import { APP_ROUTES } from "@/constants/app-routes"
import { WebPushStatusBanner } from "@/features/alerts/components/web-push-status-banner"
import { useUpsertPreferences } from "@/features/me/hooks/mutations"
import { usePreferences } from "@/features/me/hooks/queries"
import { ApiError } from "@/lib/api-errors"

const IMPORTANCE_OPTIONS: readonly ImportanceLevel[] = ["LOW", "MEDIUM", "HIGH"]

const PREMIUM_ITEMS: Record<string, string> = {
  AVOID: "Avoid premium pricing",
  NEUTRAL: "Neutral",
  WILLING_IF_WORTH: "Willing if worth it",
}

const COUNTRY_ITEMS: Record<string, string> = {
  BD: "Bangladesh (BD)",
  US: "United States (US)",
}

const CURRENCY_ITEMS: Record<string, string> = {
  BDT: "BDT (৳)",
  USD: "USD ($)",
}

export function PreferenceForm() {
  const prefsQuery = usePreferences()
  const saveMutation = useUpsertPreferences()

  const [country, setCountry] = useState<string>("")
  const [currency, setCurrency] = useState<string>("")
  const [budgetSensitivity, setBudgetSensitivity] =
    useState<ImportanceLevel | null>(null)
  const [longevityPreference, setLongevityPreference] =
    useState<ImportanceLevel | null>(null)
  const [warrantyImportance, setWarrantyImportance] =
    useState<ImportanceLevel | null>(null)
  const [premiumPreference, setPremiumPreference] =
    useState<PremiumPreference | null>(null)
  const [emailEnabled, setEmailEnabled] = useState(true)
  const [webPushEnabled, setWebPushEnabled] = useState(false)
  const [inAppEnabled, setInAppEnabled] = useState(true)

  useEffect(() => {
    const d = prefsQuery.data
    if (!d) return
    setCountry(d.country ?? "")
    setCurrency(d.currency ?? "")
    setBudgetSensitivity(d.budgetSensitivity)
    setLongevityPreference(d.longevityPreference)
    setWarrantyImportance(d.warrantyImportance)
    setPremiumPreference(d.premiumPreference)
    setEmailEnabled(d.notifications.email)
    setWebPushEnabled(d.notifications.webPush)
    setInAppEnabled(d.notifications.inApp)
  }, [prefsQuery.data])

  if (prefsQuery.isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    )
  }

  if (prefsQuery.error) {
    const isForbidden =
      prefsQuery.error instanceof ApiError &&
      prefsQuery.error.statusCode === 403
    return (
      <div className="mx-auto w-full max-w-2xl">
        {isForbidden ? (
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
          <ErrorState error={prefsQuery.error} />
        )}
      </div>
    )
  }

  return (
    <form
      className="mx-auto flex w-full max-w-2xl flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        saveMutation.mutate({
          country: country || null,
          currency: currency || null,
          budgetSensitivity,
          longevityPreference,
          warrantyImportance,
          premiumPreference,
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
          <CardTitle>Buying priorities</CardTitle>
          <CardDescription>
            Tailor research trade-offs and default market settings.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel>Country</FieldLabel>
                <Select
                  items={COUNTRY_ITEMS}
                  value={country || null}
                  onValueChange={(v) => setCountry(v ?? "")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="No preference" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="">No preference</SelectItem>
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
                  value={currency || null}
                  onValueChange={(v) => setCurrency(v ?? "")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="No preference" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="">No preference</SelectItem>
                      <SelectItem value="BDT">BDT (৳)</SelectItem>
                      <SelectItem value="USD">USD ($)</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field>
              <FieldLabel>Budget sensitivity</FieldLabel>
              <ToggleGroup
                value={budgetSensitivity ? [budgetSensitivity] : []}
                onValueChange={(next) =>
                  setBudgetSensitivity((next[0] as ImportanceLevel) ?? null)
                }
              >
                {IMPORTANCE_OPTIONS.map((lvl) => (
                  <ToggleGroupItem key={lvl} value={lvl}>
                    {lvl}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Field>

            <Field>
              <FieldLabel>Longevity importance</FieldLabel>
              <ToggleGroup
                value={longevityPreference ? [longevityPreference] : []}
                onValueChange={(next) =>
                  setLongevityPreference((next[0] as ImportanceLevel) ?? null)
                }
              >
                {IMPORTANCE_OPTIONS.map((lvl) => (
                  <ToggleGroupItem key={lvl} value={lvl}>
                    {lvl}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Field>

            <Field>
              <FieldLabel>Warranty importance</FieldLabel>
              <ToggleGroup
                value={warrantyImportance ? [warrantyImportance] : []}
                onValueChange={(next) =>
                  setWarrantyImportance((next[0] as ImportanceLevel) ?? null)
                }
              >
                {IMPORTANCE_OPTIONS.map((lvl) => (
                  <ToggleGroupItem key={lvl} value={lvl}>
                    {lvl}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Field>

            <Field>
              <FieldLabel>Premium pricing stance</FieldLabel>
              <Select
                items={PREMIUM_ITEMS}
                value={premiumPreference ?? null}
                onValueChange={(v) =>
                  setPremiumPreference((v as PremiumPreference) || null)
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="No preference" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="">No preference</SelectItem>
                    <SelectItem value="AVOID">Avoid premium pricing</SelectItem>
                    <SelectItem value="NEUTRAL">Neutral</SelectItem>
                    <SelectItem value="WILLING_IF_WORTH">
                      Willing if worth it
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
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
                onCheckedChange={setInAppEnabled}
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
                onCheckedChange={setEmailEnabled}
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
                onCheckedChange={setWebPushEnabled}
              />
            </Field>
            {webPushEnabled ? <WebPushStatusBanner compact /> : null}
          </FieldGroup>
        </CardContent>
        <CardFooter className="justify-between gap-2">
          {saveMutation.isSuccess ? (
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
          <Button type="submit" disabled={saveMutation.isPending}>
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
