import { z } from "zod"

import { CurrencyCodeSchema } from "./enums.js"

export const MoneySchema = z.object({
  amountMinor: z.number().int().nonnegative(),
  currency: CurrencyCodeSchema,
})

export type MoneyDto = z.infer<typeof MoneySchema>
