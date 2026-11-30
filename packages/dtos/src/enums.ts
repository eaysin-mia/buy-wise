import { z } from "zod"

export const CountryCodeSchema = z.string().trim().length(2).toUpperCase()
export type CountryCode = z.infer<typeof CountryCodeSchema>

export const CurrencyCodeSchema = z.string().trim().length(3).toUpperCase()
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>

export const ImportanceLevelSchema = z.enum(["LOW", "MEDIUM", "HIGH"])
export type ImportanceLevel = z.infer<typeof ImportanceLevelSchema>

export const ConditionSchema = z.enum([
  "NEW",
  "OPEN_BOX",
  "REFURBISHED",
  "USED",
  "UNKNOWN",
])
export type Condition = z.infer<typeof ConditionSchema>

export const SearchProviderSchema = z.enum(["TAVILY"])
export type SearchProvider = z.infer<typeof SearchProviderSchema>
