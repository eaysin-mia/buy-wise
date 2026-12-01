import { z } from "zod"

import { CurrencyCodeSchema } from "./primitives.js"

export const MoneySchema = z.object({
  amountMinor: z.number().int().nonnegative(),
  currency: CurrencyCodeSchema,
})

export type MoneyDto = z.infer<typeof MoneySchema>

const CURRENCY_EXPONENTS: Readonly<Record<string, number>> = {
  BHD: 3,
  CLP: 0,
  IQD: 3,
  ISK: 0,
  JOD: 3,
  JPY: 0,
  KRW: 0,
  KWD: 3,
  LYD: 3,
  OMR: 3,
  TND: 3,
  VND: 0,
}

export function getCurrencyExponent(currency: string): number {
  const code = currency.trim().toUpperCase()
  return CURRENCY_EXPONENTS[code] ?? 2
}

export function toMinorUnits(amount: number | string, currency: string): number {
  const numeric = typeof amount === "number" ? amount : Number(amount)
  if (!Number.isFinite(numeric) || numeric < 0) {
    throw new RangeError(`Invalid monetary amount: ${String(amount)}`)
  }
  const factor = 10 ** getCurrencyExponent(currency)
  return Math.round(numeric * factor)
}
