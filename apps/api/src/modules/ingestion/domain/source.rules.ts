import type { SourceMonetization, SourceType } from '@buywise/dtos';
import {
  FALLBACK_DOMAIN_RULES,
  KNOWN_SOURCES,
  TRUSTED_RETAILER_DOMAINS_BY_COUNTRY,
  type KnownSourceMeta,
} from './source-registry.js';

export const DEGRADED_FAILURE_THRESHOLD = 3;

export function normalizeSourceDomain(domainOrHost: string): string {
  return domainOrHost
    .trim()
    .toLowerCase()
    .replace(/^www\./, '');
}

export function hostnameMatchesDomain(
  hostname: string,
  sourceDomain: string,
): boolean {
  const host = normalizeSourceDomain(hostname);
  const domain = normalizeSourceDomain(sourceDomain);
  return host === domain || host.endsWith(`.${domain}`);
}

function findKnownSource(domain: string): KnownSourceMeta | undefined {
  const direct = KNOWN_SOURCES[domain];
  if (direct) return direct;

  for (const [knownDomain, meta] of Object.entries(KNOWN_SOURCES)) {
    if (hostnameMatchesDomain(domain, knownDomain)) {
      return meta;
    }
  }
  return undefined;
}

function matchFallbackRule(domain: string): {
  readonly type: SourceType;
  readonly monetization: SourceMonetization;
} {
  const matched = FALLBACK_DOMAIN_RULES.find(
    (rule) =>
      rule.suffixes?.some((suffix) => domain.endsWith(suffix)) ||
      rule.keywords?.some((kw) => domain.includes(kw)),
  );
  return {
    type: matched?.type ?? 'PROFESSIONAL_REVIEW',
    monetization: matched?.monetization ?? 'UNKNOWN',
  };
}

export function getTrustedRetailerDomainsForCountry(
  country: string,
): readonly string[] {
  return (
    TRUSTED_RETAILER_DOMAINS_BY_COUNTRY[country.trim().toUpperCase()] ?? []
  );
}

export function classifyDiscoveredSource(hostname: string): {
  readonly domain: string;
  readonly key: string;
  readonly name: string;
  readonly type: SourceType;
  readonly monetization: SourceMonetization;
} {
  const domain = normalizeSourceDomain(hostname);
  const key =
    `web-${domain.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`.slice(
      0,
      80,
    );

  const known = findKnownSource(domain);
  const classification = known
    ? { type: known.type, monetization: known.monetization ?? 'UNKNOWN' }
    : matchFallbackRule(domain);

  return {
    domain,
    key: key || 'web-discovery',
    name: known?.name ?? (domain || 'Verified Web Source'),
    ...classification,
  };
}
