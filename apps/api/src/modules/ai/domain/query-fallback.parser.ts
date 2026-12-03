import {
  type ModelInfoDto,
  type QueryIntentDto,
  QueryIntentSchema,
  type QueryParserInputDto,
} from '@buywise/dtos/ai';

const OUT_OF_SCOPE_RE =
  /\b(assignment|essay|homework|write\s+my\s+code|solve\s+this\s+equation|poem|recipe|horoscope)\b/i;

const META_HELP_RE =
  /\b(how\s+(?:does\s+|do\s+)?(?:this|buywise|the)\s+(?:system|app|site|bot|tool)\s+works?|how\s+this\s+system\s+work|what\s+can\s+(?:you|buywise)\s+do|how\s+to\s+use\s+(?:this|buywise))\b/i;

const SHOPPING_HINT_RE =
  /\b(buy|price|cost|budget|phone|mobile|smartphone|laptop|monitor|headphone|earbud|chair|ac|air\s+conditioner|emi|warranty|official|unofficial|compare|alternative|review|spec|taka|bdt|usd)\b/i;

const CATEGORY_RULES: readonly { pattern: RegExp; category: string }[] = [
  { pattern: /\b(phones?|smartphones?|mobiles?)\b/i, category: 'Smartphones' },
  { pattern: /\b(laptops?|notebooks?|macbooks?)\b/i, category: 'Laptops' },
  { pattern: /\b(monitors?|displays?)\b/i, category: 'Monitors' },
  {
    pattern: /\b(headphones?|earbuds?|tws|earphones?|audio)\b/i,
    category: 'Audio',
  },
  {
    pattern: /\b(air\s+conditioners?|inverter\s+ac|\bac\b)\b/i,
    category: 'Air Conditioners',
  },
  { pattern: /\b(chairs?|office\s+chairs?)\b/i, category: 'Office Chairs' },
];

const KNOWN_BRANDS: readonly string[] = [
  'Apple',
  'Samsung',
  'OnePlus',
  'Xiaomi',
  'Redmi',
  'Realme',
  'Walton',
  'Sony',
  'Dell',
  'Lenovo',
  'HP',
  'Asus',
  'Logitech',
  'Keychron',
  'Nothing',
  'Google',
  'Motorola',
  'Gree',
];

const REQUIREMENT_PATTERNS: readonly {
  pattern: RegExp;
  key: string;
  label: string;
  type: 'HARD_CONSTRAINT' | 'SOFT_PREFERENCE';
}[] = [
  {
    pattern: /\b5g\b/i,
    key: 'network_5g',
    label: '5G',
    type: 'HARD_CONSTRAINT',
  },
  {
    pattern: /\bofficial(\s+only)?\b/i,
    key: 'official_only',
    label: 'official warranty',
    type: 'HARD_CONSTRAINT',
  },
  {
    pattern: /\bwarranty\b/i,
    key: 'warranty',
    label: 'warranty',
    type: 'HARD_CONSTRAINT',
  },
  {
    pattern: /\bbattery\b/i,
    key: 'battery',
    label: 'good battery',
    type: 'SOFT_PREFERENCE',
  },
  {
    pattern: /\bcamera\b/i,
    key: 'camera',
    label: 'camera',
    type: 'SOFT_PREFERENCE',
  },
  {
    pattern: /\bgaming\b/i,
    key: 'gaming',
    label: 'gaming',
    type: 'SOFT_PREFERENCE',
  },
];

function extractBudgetMaxMinor(rawInput: string): number | undefined {
  const match = rawInput.match(
    /(?:under|below|within|max|up\s+to|budget(?:\s+of)?)\s*(?:৳|tk\.?|bdt|\$|usd)?\s*(\d[\d,]*)(?:\s*(k))?/i,
  );
  if (!match?.[1]) return undefined;
  const numeric = Number(match[1].replace(/,/g, ''));
  if (!Number.isFinite(numeric) || numeric <= 0) return undefined;
  const major = match[2] ? numeric * 1000 : numeric;
  return Math.round(major * 100);
}

export function buildDeterministicQueryIntent(input: QueryParserInputDto): {
  data: QueryIntentDto;
  modelInfo: ModelInfoDto;
} {
  const rawInput = input.rawInput.trim();
  const isMetaHelp =
    META_HELP_RE.test(rawInput) && !SHOPPING_HINT_RE.test(rawInput);
  const isOutOfScope =
    !isMetaHelp &&
    OUT_OF_SCOPE_RE.test(rawInput) &&
    !SHOPPING_HINT_RE.test(rawInput);

  const categoryText =
    CATEGORY_RULES.find((r) => r.pattern.test(rawInput))?.category ?? null;

  const brandNames = KNOWN_BRANDS.filter((brand) =>
    new RegExp(`\\b${brand}\\b`, 'i').test(rawInput),
  );

  const requirements = REQUIREMENT_PATTERNS.filter((r) =>
    r.pattern.test(rawInput),
  ).map((r) => ({
    key: r.key,
    label: r.label,
    type: r.type,
  }));

  const maxMinor = extractBudgetMaxMinor(rawInput);
  const budget =
    maxMinor !== undefined ? { maxMinor, currency: input.currency } : undefined;

  const hasSpecificSignal =
    isMetaHelp ||
    isOutOfScope ||
    maxMinor !== undefined ||
    requirements.length > 0 ||
    brandNames.length > 0;

  return {
    modelInfo: {
      provider: 'deterministic-fallback',
      model: 'rule-based-v1',
      promptVersion: 'query-parser.v1',
    },
    data: QueryIntentSchema.parse({
      categoryText,
      brandNames,
      productNames: [],
      ...(budget ? { budget } : {}),
      country: input.country,
      usage: [],
      requirements,
      priorities: [],
      parseConfidence: hasSpecificSignal ? 0.75 : 0.45,
      ...(isMetaHelp ? { isMetaHelp: true } : {}),
      ...(isOutOfScope ? { isOutOfScope: true } : {}),
    }),
  };
}
