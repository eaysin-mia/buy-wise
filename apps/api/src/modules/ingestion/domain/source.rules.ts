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

const KNOWN_PUBLISHER_NAMES: Readonly<Record<string, string>> = {
  'startech.com.bd': 'Star Tech',
  'applegadgetsbd.com': 'Apple Gadgets BD',
  'ryans.com': 'Ryans Computers',
  'techlandbd.com': 'Tech Land BD',
  'motionview.com.bd': 'Motion View',
  'rokomari.com': 'Rokomari',
  'daraz.com.bd': 'Daraz BD',
  'marshmallow-tech.com': 'Marshmallow Tech',
  'rtings.com': 'RTINGS',
  'tomsguide.com': "Tom's Guide",
  'techradar.com': 'TechRadar',
  'pcmag.com': 'PCMag',
  'nytimes.com': 'Wirecutter',
  'reddit.com': 'Reddit',
  'youtube.com': 'YouTube',
  'amazon.com': 'Amazon',
};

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
    name: KNOWN_PUBLISHER_NAMES[domain] ?? (domain || 'Verified Web Source'),
    type,
  };
}
