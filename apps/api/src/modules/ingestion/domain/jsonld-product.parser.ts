import { createHash } from 'node:crypto';
import { type Availability, type Condition, toMinorUnits } from '@buywise/dtos';
import {
  type ParsedIdentifierDto,
  type ParsedPageOfferDto,
  ParsedPageOfferSchema,
} from '@buywise/dtos/sources';
import { z } from 'zod';
import { stripTrackingParams } from '#infra/http/url-utils.js';

const JsonLdBrandSchema = z.union([
  z.string(),
  z.object({ name: z.string().optional() }),
]);

const JsonLdSellerSchema = z.union([
  z.string(),
  z.object({
    name: z.string().optional(),
    url: z.string().optional(),
  }),
]);

const JsonLdOfferSchema = z.object({
  price: z.union([z.number(), z.string()]).optional(),
  lowPrice: z.union([z.number(), z.string()]).optional(),
  priceCurrency: z.string().optional(),
  availability: z.string().optional(),
  itemCondition: z.string().optional(),
  seller: JsonLdSellerSchema.optional(),
  url: z.string().optional(),
});

const JsonLdPropertyValueSchema = z.object({
  name: z.string().optional(),
  value: z.union([z.string(), z.number(), z.boolean()]).optional(),
});

const JsonLdProductNodeSchema = z.object({
  '@type': z.union([z.string(), z.array(z.string())]).optional(),
  '@graph': z.array(z.unknown()).optional(),
  name: z.string().optional(),
  brand: JsonLdBrandSchema.optional(),
  model: z.string().optional(),
  mpn: z.string().optional(),
  sku: z.string().optional(),
  gtin: z.string().optional(),
  gtin14: z.string().optional(),
  gtin13: z.string().optional(),
  gtin12: z.string().optional(),
  gtin8: z.string().optional(),
  image: z.union([z.string(), z.array(z.string())]).optional(),
  offers: z.union([JsonLdOfferSchema, z.array(JsonLdOfferSchema)]).optional(),
  additionalProperty: z.array(JsonLdPropertyValueSchema).optional(),
});

type JsonLdProductNode = z.infer<typeof JsonLdProductNodeSchema>;

const SCRIPT_LD_JSON_REGEX =
  /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

const TABLE_ROW_SPEC_REGEX =
  /<tr[^>]*>\s*<(?:th|td)[^>]*>([\s\S]*?)<\/(?:th|td)>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/gi;
const DL_PAIR_SPEC_REGEX =
  /<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/gi;
const LI_COLON_SPEC_REGEX = /<li[^>]*>([\s\S]*?)<\/li>/gi;

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeSpecKey(rawKey: string): string {
  return rawKey
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

const NON_SPEC_KEY_PATTERN =
  /^(?:\d|_)|(?:branch|store|shop|location|address|delivery|shipping|warranty|emi|exchange|return|refund|authentic|genuine|best_price|service|support|hotline|phone|contact|offer|discount|promo|installment|availability|stock|outlet|showroom)/i;

function isLikelyProductSpec(
  key: string,
  rawName: string,
  rawValue: string,
): boolean {
  if (!key || !rawName || !rawValue) return false;
  if (NON_SPEC_KEY_PATTERN.test(key)) return false;
  if (rawValue.length > 180) return false;
  return true;
}

export function extractHtmlSpecs(
  html: string,
): Array<{ key: string; rawText: string }> {
  const seen = new Set<string>();
  const specs: Array<{ key: string; rawText: string }> = [];

  const pushPair = (rawName: string, rawValue: string, strict = false) => {
    const cleanName = stripHtmlTags(rawName);
    const cleanVal = stripHtmlTags(rawValue);
    if (
      !cleanName ||
      !cleanVal ||
      cleanName.length > 60 ||
      cleanVal.length > 240
    ) {
      return;
    }
    const key = normalizeSpecKey(cleanName);
    if (!key || seen.has(key)) {
      return;
    }
    if (strict && !isLikelyProductSpec(key, cleanName, cleanVal)) {
      return;
    }
    seen.add(key);
    specs.push({ key, rawText: cleanVal });
  };

  for (const match of html.matchAll(TABLE_ROW_SPEC_REGEX)) {
    if (specs.length >= 30) break;
    pushPair(match[1] ?? '', match[2] ?? '');
  }
  for (const match of html.matchAll(DL_PAIR_SPEC_REGEX)) {
    if (specs.length >= 30) break;
    pushPair(match[1] ?? '', match[2] ?? '');
  }
  for (const match of html.matchAll(LI_COLON_SPEC_REGEX)) {
    if (specs.length >= 30) break;
    const text = stripHtmlTags(match[1] ?? '');
    const colonIdx = text.indexOf(':');
    if (colonIdx > 1 && colonIdx < 45) {
      pushPair(text.slice(0, colonIdx), text.slice(colonIdx + 1), true);
    }
  }

  return specs;
}

export function computeContentHash(rawContent: string): string {
  return createHash('sha256').update(rawContent).digest('hex');
}

function isProductType(typeField: string | string[] | undefined): boolean {
  if (!typeField) return false;
  const list = Array.isArray(typeField) ? typeField : [typeField];
  return list.some((t) => t.toLowerCase().endsWith('product'));
}

function collectProductNodes(value: unknown, out: JsonLdProductNode[]): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectProductNodes(item, out);
    }
    return;
  }
  const parsed = JsonLdProductNodeSchema.safeParse(value);
  if (!parsed.success) {
    return;
  }
  if (isProductType(parsed.data['@type'])) {
    out.push(parsed.data);
  }
  if (parsed.data['@graph']) {
    for (const node of parsed.data['@graph']) {
      collectProductNodes(node, out);
    }
  }
}

function mapSchemaOrgAvailability(raw?: string): Availability {
  if (!raw) return 'UNKNOWN';
  const norm = raw.toLowerCase().replace(/[\s_-]+/g, '');
  if (norm.includes('limitedavailability')) return 'LOW_STOCK';
  if (norm.includes('instock')) return 'IN_STOCK';
  if (norm.includes('outofstock') || norm.includes('soldout')) {
    return 'OUT_OF_STOCK';
  }
  if (norm.includes('preorder')) return 'PREORDER';
  if (norm.includes('backorder')) return 'BACKORDER';
  if (norm.includes('discontinued')) return 'DISCONTINUED';
  return 'UNKNOWN';
}

function mapSchemaOrgCondition(raw?: string): Condition {
  if (!raw) return 'NEW';
  const norm = raw.toLowerCase();
  if (norm.includes('refurbished')) return 'REFURBISHED';
  if (norm.includes('used')) return 'USED';
  if (norm.includes('damaged') || norm.includes('open')) return 'OPEN_BOX';
  if (norm.includes('new')) return 'NEW';
  return 'NEW';
}

function extractMetaContent(
  html: string,
  keys: readonly string[],
): string | undefined {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const propFirst = new RegExp(
      `<meta[^>]+(?:property|name|itemprop)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
      'i',
    );
    const contentFirst = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name|itemprop)=["']${escaped}["']`,
      'i',
    );
    const match = html.match(propFirst) ?? html.match(contentFirst);
    const val = match?.[1]?.trim();
    if (val) return val;
  }
  return undefined;
}

function parseOpenGraphFallback(input: {
  html: string;
  url: string;
  sourceId: string;
  defaultCountry: string;
  defaultCurrency: string;
  sellerNameFallback?: string;
  fetchedAtIso?: string;
}): ParsedPageOfferDto | null {
  const rawPrice = extractMetaContent(input.html, [
    'product:price:amount',
    'og:price:amount',
    'price',
  ]);
  if (!rawPrice) return null;

  const title =
    extractMetaContent(input.html, ['og:title', 'twitter:title']) ??
    input.html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim();
  if (!title) return null;

  const currency = (
    extractMetaContent(input.html, [
      'product:price:currency',
      'og:price:currency',
      'priceCurrency',
    ]) ?? input.defaultCurrency
  ).toUpperCase();
  const normalizedPriceMatch = rawPrice
    .replace(/,/g, '')
    .match(/\d+(?:\.\d{1,2})?/);
  if (!normalizedPriceMatch) return null;
  const numericPrice = Number.parseFloat(normalizedPriceMatch[0]);
  if (!Number.isFinite(numericPrice) || numericPrice <= 0) return null;

  const priceMinor = toMinorUnits(numericPrice, currency);
  const availability = mapSchemaOrgAvailability(
    extractMetaContent(input.html, ['product:availability', 'availability']),
  );
  const ogImage = extractMetaContent(input.html, ['og:image']);
  const canonicalUrl = stripTrackingParams(input.url);

  const parsed = ParsedPageOfferSchema.safeParse({
    sourceId: input.sourceId,
    url: input.url,
    canonicalUrl,
    title: title.slice(0, 200),
    identifiers: [],
    attributes: {},
    sellerName: input.sellerNameFallback,
    condition: 'NEW',
    country: input.defaultCountry.toUpperCase(),
    currency,
    priceMinor,
    availability,
    imageUrls: ogImage ? [ogImage] : [],
    specs: extractHtmlSpecs(input.html),
    snapshot: {
      contentHash: computeContentHash(input.html),
      fetchedAt: input.fetchedAtIso ?? new Date().toISOString(),
      finalUrl: canonicalUrl,
    },
  });

  return parsed.success ? parsed.data : null;
}

export function parseJsonLdProductPage(input: {
  html: string;
  url: string;
  sourceId: string;
  defaultCountry: string;
  defaultCurrency: string;
  sellerNameFallback: string;
  fetchedAtIso?: string;
}): ParsedPageOfferDto | null {
  const candidates: JsonLdProductNode[] = [];

  for (const match of input.html.matchAll(SCRIPT_LD_JSON_REGEX)) {
    const body = match[1]?.trim();
    if (!body) continue;
    try {
      const json: unknown = JSON.parse(body);
      collectProductNodes(json, candidates);
    } catch {
      // Ignore malformed third-party JSON-LD script blocks
    }
  }

  const product = candidates[0];
  if (!product?.name) {
    return parseOpenGraphFallback(input);
  }

  const offersList = product.offers
    ? Array.isArray(product.offers)
      ? product.offers
      : [product.offers]
    : [];
  const primaryOffer = offersList[0];

  const currency = (
    primaryOffer?.priceCurrency ?? input.defaultCurrency
  ).toUpperCase();
  const rawPrice = primaryOffer?.price ?? primaryOffer?.lowPrice;

  let priceMinor: number | undefined;
  if (rawPrice !== undefined) {
    try {
      priceMinor = toMinorUnits(rawPrice, currency);
    } catch {
      priceMinor = undefined;
    }
  }

  const identifiers: ParsedIdentifierDto[] = [];
  const gtinCandidate =
    product.gtin14 ??
    product.gtin13 ??
    product.gtin12 ??
    product.gtin ??
    product.gtin8;
  if (gtinCandidate) {
    identifiers.push({
      type: 'GTIN',
      value: gtinCandidate,
      originalFormat: product.gtin13 ? 'EAN' : product.gtin12 ? 'UPC' : 'GTIN',
    });
  }
  if (product.mpn) {
    identifiers.push({ type: 'MPN', value: product.mpn });
  }
  if (product.model) {
    identifiers.push({ type: 'MODEL_NUMBER', value: product.model });
  }
  if (product.sku) {
    identifiers.push({ type: 'SKU', value: product.sku });
  }

  const brandName =
    typeof product.brand === 'string' ? product.brand : product.brand?.name;

  const sellerName =
    (typeof primaryOffer?.seller === 'string'
      ? primaryOffer.seller
      : primaryOffer?.seller?.name) ?? input.sellerNameFallback;
  const sellerUrl =
    typeof primaryOffer?.seller === 'object'
      ? primaryOffer.seller.url
      : undefined;

  const imageUrls = product.image
    ? (Array.isArray(product.image) ? product.image : [product.image]).slice(
        0,
        12,
      )
    : [];

  const jsonLdSpecs = (product.additionalProperty ?? [])
    .filter((prop) => prop.name && prop.value !== undefined)
    .slice(0, 50)
    .map((prop) => ({
      key: normalizeSpecKey(prop.name ?? ''),
      rawText: String(prop.value).trim().slice(0, 240),
    }))
    .filter((s) => s.key.length > 0 && s.rawText.length > 0);

  const specs =
    jsonLdSpecs.length > 0 ? jsonLdSpecs : extractHtmlSpecs(input.html);

  const canonicalUrl = stripTrackingParams(input.url);
  const parsed = ParsedPageOfferSchema.safeParse({
    sourceId: input.sourceId,
    url: input.url,
    canonicalUrl,
    title: product.name,
    ...(brandName ? { brandName } : {}),
    ...((product.model ?? product.mpn)
      ? { modelNumber: product.model ?? product.mpn }
      : {}),
    ...(product.sku ? { sku: product.sku } : {}),
    identifiers,
    attributes: {},
    sellerName,
    ...(sellerUrl ? { sellerUrl } : {}),
    condition: mapSchemaOrgCondition(primaryOffer?.itemCondition),
    country: input.defaultCountry.toUpperCase(),
    currency,
    ...(priceMinor !== undefined ? { priceMinor } : {}),
    availability: mapSchemaOrgAvailability(primaryOffer?.availability),
    imageUrls,
    specs,
    snapshot: {
      contentHash: computeContentHash(input.html),
      fetchedAt: input.fetchedAtIso ?? new Date().toISOString(),
      finalUrl: canonicalUrl,
    },
  });

  return parsed.success ? parsed.data : null;
}
