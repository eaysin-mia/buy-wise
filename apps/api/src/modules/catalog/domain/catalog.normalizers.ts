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
