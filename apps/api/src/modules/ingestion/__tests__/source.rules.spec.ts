import { describe, expect, it } from 'vitest';
import { extractPriceFromText } from '../domain/price-snippet.parser.js';
import {
  classifyDiscoveredSource,
  getTrustedRetailerDomainsForCountry,
  hostnameMatchesDomain,
  normalizeSourceDomain,
} from '../domain/source.rules.js';

describe('source.rules', () => {
  it('normalizes hostnames and matches subdomains', () => {
    expect(normalizeSourceDomain(' WWW.Ryans.Com ')).toBe('ryans.com');
    expect(
      hostnameMatchesDomain('shop.startech.com.bd', 'startech.com.bd'),
    ).toBe(true);
    expect(hostnameMatchesDomain('notryans.com', 'ryans.com')).toBe(false);
  });

  it('classifies known retailers, aggregators, reviews, and community from registry', () => {
    expect(classifyDiscoveredSource('www.ryans.com')).toMatchObject({
      domain: 'ryans.com',
      name: 'Ryans Computers',
      type: 'RETAILER',
    });
    expect(classifyDiscoveredSource('www.gadgetandgear.com')).toMatchObject({
      domain: 'gadgetandgear.com',
      name: 'Gadget & Gear',
      type: 'RETAILER',
    });
    expect(classifyDiscoveredSource('www.daraz.com.bd')).toMatchObject({
      domain: 'daraz.com.bd',
      name: 'Daraz BD',
      type: 'MARKETPLACE',
    });
    expect(classifyDiscoveredSource('www.tomsguide.com')).toMatchObject({
      domain: 'tomsguide.com',
      name: "Tom's Guide",
      type: 'PROFESSIONAL_REVIEW',
      monetization: 'AFFILIATE',
    });
    expect(classifyDiscoveredSource('old.reddit.com')).toMatchObject({
      domain: 'old.reddit.com',
      name: 'Reddit',
      type: 'COMMUNITY',
      monetization: 'NONE',
    });
  });

  it('applies fallback domain rules for unknown hosts without else-if sprawl', () => {
    expect(classifyDiscoveredSource('newstore.com.bd')).toMatchObject({
      type: 'RETAILER',
    });
    expect(classifyDiscoveredSource('deals.example-shop.io')).toMatchObject({
      type: 'RETAILER',
    });
    expect(classifyDiscoveredSource('tech-forum.example.org')).toMatchObject({
      type: 'COMMUNITY',
      monetization: 'NONE',
    });
    expect(classifyDiscoveredSource('anandtech.com')).toMatchObject({
      type: 'PROFESSIONAL_REVIEW',
      monetization: 'UNKNOWN',
    });
  });

  it('returns trusted retailer domains for BD and US and empty list for unconfigured countries', () => {
    const bdDomains = getTrustedRetailerDomainsForCountry('bd');
    expect(bdDomains).toContain('startech.com.bd');
    expect(bdDomains).toContain('ryans.com');
    expect(bdDomains).toContain('pickaboo.com');
    expect(bdDomains).toContain('transcomdigital.com');

    expect(getTrustedRetailerDomainsForCountry('US')).toContain('amazon.com');
    expect(getTrustedRetailerDomainsForCountry('JP')).toEqual([]);
  });

  it('extracts BDT and USD prices from snippets using table-driven rules', () => {
    expect(extractPriceFromText('Price: 12,200৳ at Star Tech', 'BDT')).toEqual({
      amountMinor: 1220000,
      currency: 'BDT',
    });
    expect(extractPriceFromText('Special Price Tk 10,900', 'BDT')).toEqual({
      amountMinor: 1090000,
      currency: 'BDT',
    });
    expect(extractPriceFromText('Available for $99.99 online', 'USD')).toEqual({
      amountMinor: 9999,
      currency: 'USD',
    });
    expect(extractPriceFromText('No price listed here', 'BDT')).toBeNull();
  });
});
