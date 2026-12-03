import type { ListingFlagItemDto } from '@buywise/dtos/listings';

export function detectInflatedListPriceFlag(input: {
  readonly priceMinor?: number;
  readonly listPriceMinor?: number;
  readonly detectedAtIso?: string;
}): ListingFlagItemDto | null {
  if (
    input.priceMinor === undefined ||
    input.listPriceMinor === undefined ||
    input.priceMinor <= 0 ||
    input.listPriceMinor <= input.priceMinor * 1.25
  ) {
    return null;
  }

  return {
    code: 'INFLATED_LIST_PRICE',
    severity: 'INFO',
    detail:
      'Struck-through list price is more than 25% above the current selling price.',
    detectedAt: input.detectedAtIso ?? new Date().toISOString(),
  };
}
