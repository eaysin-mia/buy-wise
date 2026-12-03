import { z } from "zod"

export const CountryCodeSchema = z.string().trim().length(2).toUpperCase()
export type CountryCode = z.infer<typeof CountryCodeSchema>

export const CurrencyCodeSchema = z.string().trim().length(3).toUpperCase()
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>

export const SlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase kebab-case")

export type Slug = z.infer<typeof SlugSchema>

export const ObjectIdStringSchema = z
  .string()
  .trim()
  .length(24)
  .regex(/^[a-f0-9]{24}$/, "Must be a 24-character hex ObjectId")

export type ObjectIdString = z.infer<typeof ObjectIdStringSchema>

export const IsoDateTimeSchema = z.string().datetime()

export type IsoDateTime = z.infer<typeof IsoDateTimeSchema>
