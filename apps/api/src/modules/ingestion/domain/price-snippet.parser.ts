import { toMinorUnits } from '@buywise/dtos';

export interface CurrencyPatternRule {
  readonly currency: string;
  readonly patterns: readonly RegExp[];
  readonly minMajor: number;
}

const CURRENCY_EXTRACTION_RULES: readonly CurrencyPatternRule[] = [
  {
    currency: 'BDT',
    minMajor: 50,
    patterns: [
      /(?:৳|bdt|tk\.?|taka)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i,
      /([0-9][0-9,]*(?:\.\d{1,2})?)\s*(?:৳|(?:bdt|tk\.?|taka)\b)/i,
    ],
  },
  {
    currency: 'USD',
    minMajor: 1,
    patterns: [
      /\$\s*([0-9][0-9,]*(?:\.\d{1,2})?)/,
      /(?:usd)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i,
      /([0-9][0-9,]*(?:\.\d{1,2})?)\s*usd\b/i,
    ],
  },
];

function matchRulePrice(
  text: string,
  rule: CurrencyPatternRule,
): { readonly amountMinor: number; readonly currency: string } | null {
  for (const pattern of rule.patterns) {
    const match = pattern.exec(text);
    const rawNumber = match?.[1]?.replace(/,/g, '');
    if (!rawNumber) continue;
    const major = Number.parseFloat(rawNumber);
    if (!Number.isFinite(major) || major < rule.minMajor) continue;
    try {
      return {
        amountMinor: toMinorUnits(major, rule.currency),
        currency: rule.currency,
      };
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * Extracts a normalized monetary price from retailer snippet or extracted page text
 * using a declarative currency-pattern table (preferring `preferredCurrency` first).
 */
export function extractPriceFromText(
  text: string,
  preferredCurrency = 'BDT',
): { readonly amountMinor: number; readonly currency: string } | null {
  const normalizedPreferred = preferredCurrency.trim().toUpperCase();
  const orderedRules = [
    ...CURRENCY_EXTRACTION_RULES.filter(
      (r) => r.currency === normalizedPreferred,
    ),
    ...CURRENCY_EXTRACTION_RULES.filter(
      (r) => r.currency !== normalizedPreferred,
    ),
  ];

  for (const rule of orderedRules) {
    const matched = matchRulePrice(text, rule);
    if (matched) return matched;
  }
  return null;
}
