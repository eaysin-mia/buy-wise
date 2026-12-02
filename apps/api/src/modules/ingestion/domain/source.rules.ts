import type { SourceType } from '@buywise/dtos';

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

export function classifyDiscoveredSource(hostname: string): {
  readonly domain: string;
  readonly key: string;
  readonly name: string;
  readonly type: SourceType;
} {
  const domain = normalizeSourceDomain(hostname);
  const key =
    `web-${domain.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`.slice(
      0,
      80,
    );

  let type: SourceType = 'PROFESSIONAL_REVIEW';
  if (
    domain.includes('reddit.com') ||
    domain.includes('quora.com') ||
    domain.includes('forum') ||
    domain.includes('stackexchange.com')
  ) {
    type = 'COMMUNITY';
  } else if (
    domain.endsWith('.com.bd') ||
    domain.includes('shop') ||
    domain.includes('store') ||
    domain.includes('gadgets') ||
    domain.includes('tech') ||
    domain.includes('amazon.') ||
    domain.includes('alibaba.') ||
    domain.includes('rokomari.') ||
    domain.includes('daraz.')
  ) {
    type = 'RETAILER';
  }

  return {
    domain,
    key: key || 'web-discovery',
    name: domain || 'Web Source',
    type,
  };
}
