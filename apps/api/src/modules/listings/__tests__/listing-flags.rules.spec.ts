import { describe, expect, it } from 'vitest';
import { detectInflatedListPriceFlag } from '../domain/listing-flags.rules.js';

describe('listing-flags.rules', () => {
  it('flags INFLATED_LIST_PRICE when listPriceMinor exceeds priceMinor by more than 25%', () => {
    const flag = detectInflatedListPriceFlag({
      priceMinor: 3049900,
      listPriceMinor: 4690000,
      detectedAtIso: '2026-12-03T00:00:00.000Z',
    });

    expect(flag).toEqual({
      code: 'INFLATED_LIST_PRICE',
      severity: 'INFO',
      detail:
        'Struck-through list price is more than 25% above the current selling price.',
      detectedAt: '2026-12-03T00:00:00.000Z',
    });
  });

  it('returns null when discount is within 25% or listPriceMinor is absent', () => {
    expect(
      detectInflatedListPriceFlag({
        priceMinor: 10000,
        listPriceMinor: 12000,
      }),
    ).toBeNull();
    expect(detectInflatedListPriceFlag({ priceMinor: 10000 })).toBeNull();
  });
});
