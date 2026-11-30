import { z } from "zod"

export const MoneySchema = z.object({
  amountMinor: z.number().int().nonnegative(),
  currency: z.string().length(3).toUpperCase(),
})

export type MoneyDto = z.infer<typeof MoneySchema>
