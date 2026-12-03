import type { SourceMonetization, SourceType } from '@buywise/dtos';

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
  'dazzle.com.bd': 'Dazzle',
  'mobiledokan.com': 'MobileDokan',
  'bdstall.com': 'bdstall',
  'smartprix.com': 'Smartprix',
  '91mobiles.com': '91mobiles',
  'gsmarena.com': 'GSMArena',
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
  readonly monetization: SourceMonetization;
} {
  const domain = normalizeSourceDomain(hostname);
  const key =
    `web-${domain.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`.slice(
      0,
      80,
    );

  let type: SourceType = 'PROFESSIONAL_REVIEW';
  let monetization: SourceMonetization = 'UNKNOWN';

  if (
    domain.includes('reddit.com') ||
    domain.includes('quora.com') ||
    domain.includes('forum') ||
    domain.includes('nothing.community') ||
    domain.includes('stackexchange.com')
  ) {
    type = 'COMMUNITY';
    monetization = 'NONE';
  } else if (
    domain.includes('mobiledokan.') ||
    domain.includes('bdstall.') ||
    domain.includes('smartprix.') ||
    domain.includes('91mobiles.')
  ) {
    type = 'PRICE_AGGREGATOR';
  } else if (
    domain.endsWith('.com.bd') ||
    domain === 'ryans.com' ||
    domain.endsWith('.ryans.com') ||
    domain === 'gadgetandgear.com' ||
    domain.endsWith('.gadgetandgear.com') ||
    domain.includes('shop') ||
    domain.includes('store') ||
    domain.includes('gadgets') ||
    domain.includes('dazzle.') ||
    domain.includes('amazon.') ||
    domain.includes('alibaba.') ||
    domain.includes('rokomari.') ||
    domain.includes('daraz.')
  ) {
    type = 'RETAILER';
  } else if (
    domain.includes('tomsguide.') ||
    domain.includes('techradar.') ||
    domain.includes('nytimes.')
  ) {
    monetization = 'AFFILIATE';
  }

  return {
    domain,
    key: key || 'web-discovery',
    name: KNOWN_PUBLISHER_NAMES[domain] ?? (domain || 'Verified Web Source'),
    type,
    monetization,
  };
}
