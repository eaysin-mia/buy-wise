import type { SourceMonetization, SourceType } from '@buywise/dtos';

export interface KnownSourceMeta {
  readonly name: string;
  readonly type: SourceType;
  readonly monetization?: SourceMonetization;
}

export const KNOWN_SOURCES: Readonly<Record<string, KnownSourceMeta>> = {
  // Bangladesh PC, Laptops & Peripherals
  'startech.com.bd': { name: 'Star Tech', type: 'RETAILER' },
  'ryans.com': { name: 'Ryans Computers', type: 'RETAILER' },
  'techlandbd.com': { name: 'Tech Land BD', type: 'RETAILER' },
  'binarylogic.com.bd': { name: 'Binary Logic', type: 'RETAILER' },
  'skyland.com.bd': { name: 'Skyland Computer BD', type: 'RETAILER' },
  'ultratech.com.bd': { name: 'Ultra Technology', type: 'RETAILER' },
  'vibegaming.com.bd': { name: 'Vibe Gaming', type: 'RETAILER' },
  'computersource.com.bd': { name: 'Computer Source', type: 'RETAILER' },
  'mcsolution.com.bd': { name: 'MC Solution BD', type: 'RETAILER' },
  'pchouse.com.bd': { name: 'PC House BD', type: 'RETAILER' },

  // Bangladesh Smartphones & Gadgets
  'pickaboo.com': { name: 'Pickaboo', type: 'RETAILER' },
  'gadgetandgear.com': { name: 'Gadget & Gear', type: 'RETAILER' },
  'applegadgetsbd.com': { name: 'Apple Gadgets BD', type: 'RETAILER' },
  'sumashtech.com': { name: 'Sumash Tech', type: 'RETAILER' },
  'dazzle.com.bd': { name: 'Dazzle', type: 'RETAILER' },
  'kryinternational.com': { name: 'KRY International', type: 'RETAILER' },
  'motionview.com.bd': { name: 'Motion View', type: 'RETAILER' },

  // Bangladesh Home Appliances & General Marketplaces
  'transcomdigital.com': {
    name: 'Transcom Digital',
    type: 'OFFICIAL_RETAILER',
  },
  'waltonplaza.com.bd': { name: 'Walton Plaza', type: 'OFFICIAL_RETAILER' },
  'rangsemart.com.bd': { name: 'Rangs eMart', type: 'OFFICIAL_RETAILER' },
  'daraz.com.bd': { name: 'Daraz BD', type: 'MARKETPLACE' },
  'othoba.com': { name: 'Othoba', type: 'MARKETPLACE' },
  'rokomari.com': { name: 'Rokomari', type: 'RETAILER' },
  'chaldal.com': { name: 'Chaldal', type: 'RETAILER' },

  // Bangladesh Price Aggregators
  'mobiledokan.com': { name: 'MobileDokan', type: 'PRICE_AGGREGATOR' },
  'bdstall.com': { name: 'bdstall', type: 'PRICE_AGGREGATOR' },

  // Global / Cross-Border Retailers & Official Brand Stores
  'amazon.com': { name: 'Amazon', type: 'MARKETPLACE' },
  'aliexpress.com': { name: 'AliExpress', type: 'MARKETPLACE' },
  'bhphotovideo.com': { name: 'B&H Photo Video', type: 'RETAILER' },
  'newegg.com': { name: 'Newegg', type: 'RETAILER' },
  'bestbuy.com': { name: 'Best Buy', type: 'RETAILER' },
  'ebay.com': { name: 'eBay', type: 'MARKETPLACE' },
  'logitech.com': { name: 'Logitech', type: 'OFFICIAL_RETAILER' },
  'keychron.com': { name: 'Keychron', type: 'OFFICIAL_RETAILER' },
  'apple.com': { name: 'Apple', type: 'OFFICIAL_RETAILER' },
  'samsung.com': { name: 'Samsung', type: 'OFFICIAL_RETAILER' },
  'sony.com': { name: 'Sony', type: 'OFFICIAL_RETAILER' },

  // International Aggregators, Reviews & Community
  'smartprix.com': { name: 'Smartprix', type: 'PRICE_AGGREGATOR' },
  '91mobiles.com': { name: '91mobiles', type: 'PRICE_AGGREGATOR' },
  'gsmarena.com': { name: 'GSMArena', type: 'PROFESSIONAL_REVIEW' },
  'marshmallow-tech.com': {
    name: 'Marshmallow Tech',
    type: 'PROFESSIONAL_REVIEW',
  },
  'rtings.com': { name: 'RTINGS', type: 'PROFESSIONAL_REVIEW' },
  'tomsguide.com': {
    name: "Tom's Guide",
    type: 'PROFESSIONAL_REVIEW',
    monetization: 'AFFILIATE',
  },
  'techradar.com': {
    name: 'TechRadar',
    type: 'PROFESSIONAL_REVIEW',
    monetization: 'AFFILIATE',
  },
  'pcmag.com': { name: 'PCMag', type: 'PROFESSIONAL_REVIEW' },
  'nytimes.com': {
    name: 'Wirecutter',
    type: 'PROFESSIONAL_REVIEW',
    monetization: 'AFFILIATE',
  },
  'reddit.com': {
    name: 'Reddit',
    type: 'COMMUNITY',
    monetization: 'NONE',
  },
  'youtube.com': {
    name: 'YouTube',
    type: 'COMMUNITY',
    monetization: 'NONE',
  },
};

export const TRUSTED_RETAILER_DOMAINS_BY_COUNTRY: Readonly<
  Record<string, readonly string[]>
> = {
  BD: [
    'startech.com.bd',
    'ryans.com',
    'techlandbd.com',
    'pickaboo.com',
    'gadgetandgear.com',
    'applegadgetsbd.com',
    'sumashtech.com',
    'mcsolution.com.bd',
    'pchouse.com.bd',
    'binarylogic.com.bd',
    'skyland.com.bd',
    'transcomdigital.com',
    'daraz.com.bd',
    'mobiledokan.com',
  ],
  US: ['amazon.com', 'bestbuy.com', 'bhphotovideo.com', 'newegg.com'],
};

export interface FallbackDomainRule {
  readonly type: SourceType;
  readonly monetization?: SourceMonetization;
  readonly suffixes?: readonly string[];
  readonly keywords?: readonly string[];
}

export const FALLBACK_DOMAIN_RULES: readonly FallbackDomainRule[] = [
  {
    type: 'COMMUNITY',
    monetization: 'NONE',
    keywords: [
      'reddit.com',
      'quora.com',
      'forum',
      'nothing.community',
      'stackexchange.com',
    ],
  },
  {
    type: 'PRICE_AGGREGATOR',
    keywords: ['mobiledokan.', 'bdstall.', 'smartprix.', '91mobiles.'],
  },
  {
    type: 'RETAILER',
    suffixes: ['.com.bd'],
    keywords: ['shop', 'store', 'gadgets', 'dazzle.', 'rokomari.'],
  },
  {
    type: 'MARKETPLACE',
    keywords: ['amazon.', 'alibaba.', 'aliexpress.', 'daraz.', 'ebay.'],
  },
];
