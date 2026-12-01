import { getCurrencyExponent, type MoneyDto } from "@buywise/dtos"

export function fromMinorUnits(amountMinor: number, currency: string): number {
  const factor = 10 ** getCurrencyExponent(currency)
  return amountMinor / factor
}

export function formatMoney(
  money: MoneyDto | { amountMinor: number; currency: string },
  locale?: string
): string {
  const exponent = getCurrencyExponent(money.currency)
  const major = fromMinorUnits(money.amountMinor, money.currency)
  const resolvedLocale =
    locale ?? (money.currency.toUpperCase() === "BDT" ? "en-BD" : "en-US")

  try {
    return new Intl.NumberFormat(resolvedLocale, {
      style: "currency",
      currency: money.currency.toUpperCase(),
      minimumFractionDigits: exponent === 0 ? 0 : 0,
      maximumFractionDigits: exponent,
    }).format(major)
  } catch {
    return `${money.currency.toUpperCase()} ${major.toFixed(exponent)}`
  }
}
