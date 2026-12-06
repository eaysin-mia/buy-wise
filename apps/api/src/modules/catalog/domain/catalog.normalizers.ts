import type { IdentifierType } from '@buywise/dtos';
import type { VariantOptionDto } from '@buywise/dtos/catalog';

export function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function normalizeOptionValue(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, '');
}

export function buildCanonicalVariantKey(options: VariantOptionDto[]): string {
  if (options.length === 0) {
    return 'default';
  }
  return [...options]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(
      (opt) =>
        `${opt.key.trim().toLowerCase()}=${normalizeOptionValue(opt.value)}`,
    )
    .join('|');
}

export function normalizeIdentifierValue(
  type: IdentifierType,
  rawValue: string,
): string {
  const compact = rawValue.trim().replace(/[\s-]+/g, '');
  if (type === 'GTIN') {
    return compact.padStart(14, '0');
  }
  return compact.toUpperCase();
}

export function resolveIdentifierScopeKey(
  type: IdentifierType,
  brandId: string,
  sourceId?: string,
): string {
  if (type === 'GTIN') {
    return 'GLOBAL';
  }
  if (type === 'MPN' || type === 'MODEL_NUMBER') {
    return `BRAND:${brandId}`;
  }
  return `SOURCE:${sourceId ?? 'UNKNOWN'}`;
}

export function buildProductSearchText(parts: {
  brandName: string;
  name: string;
  modelNumber?: string;
  aliases: string[];
}): string {
  return [
    parts.brandName,
    parts.name,
    ...(parts.modelNumber ? [parts.modelNumber] : []),
    ...parts.aliases,
  ]
    .join(' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function slugifyCatalogName(value: string, maxLength = 100): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
}

const LAUNCH_CATEGORY_RULES: Array<{
  slug: string;
  name: string;
  pattern: RegExp;
}> = [
  {
    slug: 'laptops',
    name: 'Laptops',
    pattern:
      /\b(laptop|notebook|ultrabook|macbook|chromebook|thinkpad|vivobook|zenbook|ideapad|inspiron|pavilion|probook|elitebook|rog|legion|omen)\b/i,
  },
  {
    slug: 'audio',
    name: 'Audio',
    pattern:
      /\b(headphone|headphones|earbud|earbuds|earphone|earphones|tws|airpods|speaker|speakers|soundbar|headset|anc)\b/i,
  },
  {
    slug: 'smartphones',
    name: 'Smartphones',
    pattern:
      /\b(smartphone|smartphones|phone|mobile|5g|iphone|galaxy|pixel|redmi|poco|oneplus|realme|vivo|oppo|xiaomi|nothing|motorola|nokia)\b/i,
  },
];

export function inferLaunchCategory(
  title: string,
  attributes?: Record<string, string>,
): { slug: string; name: string } {
  const haystack = [title, ...Object.values(attributes ?? {})].join(' ');
  for (const rule of LAUNCH_CATEGORY_RULES) {
    if (rule.pattern.test(haystack)) {
      return { slug: rule.slug, name: rule.name };
    }
  }
  return { slug: 'electronics', name: 'Electronics' };
}
