import type { SellerType } from '@buywise/dtos';
import type { SourceDto } from '@buywise/dtos/sources';
import { UnsafeOutboundUrlError } from './listings.errors.js';

export function assertSafeHttpUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new UnsafeOutboundUrlError();
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new UnsafeOutboundUrlError();
  }
  return parsed.toString();
}

export function slugifySeller(name: string, sourceKey: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${sourceKey}-${base || 'seller'}`.slice(0, 80);
}

export function mapSourceTypeToSellerType(
  sourceType: SourceDto['type'],
): SellerType {
  if (sourceType === 'MANUFACTURER') return 'MANUFACTURER_STORE';
  if (sourceType === 'OFFICIAL_RETAILER') return 'OFFICIAL_RETAILER';
  if (sourceType === 'RETAILER') return 'RETAILER';
  if (sourceType === 'MARKETPLACE') return 'MARKETPLACE_SELLER';
  return 'UNKNOWN';
}
