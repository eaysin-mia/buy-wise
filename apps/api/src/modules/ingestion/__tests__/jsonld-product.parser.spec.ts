import { describe, expect, it } from 'vitest';
import {
  computeContentHash,
  parseJsonLdProductPage,
} from '../domain/jsonld-product.parser.js';

const SOURCE_ID = '65f1a2b3c4d5e6f7a8b9c011';

describe('jsonld-product.parser', () => {
  it('extracts @graph Product + Offer into normalized ParsedPageOfferDto with minor units and SHA-256 hash', () => {
    const html = `
      <html><head>
      <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Product",
            "name": "Sony WH-1000XM5 Wireless Headphones",
            "brand": { "@type": "Brand", "name": "Sony" },
            "mpn": "WH1000XM5/B",
            "gtin13": "4548736132566",
            "sku": "SKU-XM5-BLK",
            "image": ["https://cdn.example.com/xm5.jpg"],
            "additionalProperty": [
              { "@type": "PropertyValue", "name": "Battery Life", "value": "30 hours" }
            ],
            "offers": {
              "@type": "Offer",
              "price": "38500.50",
              "priceCurrency": "BDT",
              "availability": "https://schema.org/InStock",
              "itemCondition": "https://schema.org/NewCondition",
              "seller": { "@type": "Organization", "name": "Startech BD" }
            }
          }
        ]
      }
      </script>
      </head></html>
    `;

    const parsed = parseJsonLdProductPage({
      html,
      url: 'https://shop.example.com/p/sony-xm5?utm_source=test&fbclid=abc',
      sourceId: SOURCE_ID,
      defaultCountry: 'BD',
      defaultCurrency: 'BDT',
      sellerNameFallback: 'Default Shop',
      fetchedAtIso: '2026-12-01T00:00:00.000Z',
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.canonicalUrl).toBe('https://shop.example.com/p/sony-xm5');
    expect(parsed?.priceMinor).toBe(3850050);
    expect(parsed?.currency).toBe('BDT');
    expect(parsed?.availability).toBe('IN_STOCK');
    expect(parsed?.condition).toBe('NEW');
    expect(parsed?.brandName).toBe('Sony');
    expect(parsed?.identifiers).toEqual(
      expect.arrayContaining([
        { type: 'GTIN', value: '4548736132566', originalFormat: 'EAN' },
        { type: 'MPN', value: 'WH1000XM5/B' },
        { type: 'SKU', value: 'SKU-XM5-BLK' },
      ]),
    );
    expect(parsed?.specs).toEqual([
      { key: 'battery_life', rawText: '30 hours' },
    ]);
    expect(parsed?.snapshot.contentHash).toBe(computeContentHash(html));
  });

  it('returns null when page contains no Schema.org Product JSON-LD', () => {
    const parsed = parseJsonLdProductPage({
      html: '<html><body><h1>No metadata</h1></body></html>',
      url: 'https://shop.example.com/p/none',
      sourceId: SOURCE_ID,
      defaultCountry: 'BD',
      defaultCurrency: 'BDT',
      sellerNameFallback: 'Shop',
    });
    expect(parsed).toBeNull();
  });

  it('handles malformed JSON-LD and negative prices gracefully without throwing', () => {
    const html = `
      <script type="application/ld+json">{ invalid json }</script>
      <script type="application/ld+json">
      {
        "@type": "Product",
        "name": "Budget Earbuds",
        "offers": {
          "price": "-10",
          "priceCurrency": "USD",
          "itemCondition": "https://schema.org/RefurbishedCondition",
          "availability": "https://schema.org/LimitedAvailability"
        }
      }
      </script>
    `;
    const parsed = parseJsonLdProductPage({
      html,
      url: 'https://shop.example.com/p/earbuds',
      sourceId: SOURCE_ID,
      defaultCountry: 'US',
      defaultCurrency: 'USD',
      sellerNameFallback: 'Fallback Store',
    });

    expect(parsed?.priceMinor).toBeUndefined();
    expect(parsed?.condition).toBe('REFURBISHED');
    expect(parsed?.availability).toBe('LOW_STOCK');
    expect(parsed?.sellerName).toBe('Fallback Store');
  });

  it('falls back to OpenGraph meta tags and parses first price cleanly from ranges', () => {
    const html = `
      <html><head>
        <meta property="og:title" content="Google Pixel 9 Pro" />
        <meta property="product:price:amount" content="৳114,999 - ৳125,000" />
        <meta property="product:price:currency" content="BDT" />
        <meta property="product:availability" content="in stock" />
      </head></html>
    `;
    const parsed = parseJsonLdProductPage({
      html,
      url: 'https://shop.example.com/p/pixel-9-pro',
      sourceId: SOURCE_ID,
      defaultCountry: 'BD',
      defaultCurrency: 'BDT',
      sellerNameFallback: 'Example Shop',
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.title).toBe('Google Pixel 9 Pro');
    expect(parsed?.priceMinor).toBe(11499900);
    expect(parsed?.currency).toBe('BDT');
    expect(parsed?.availability).toBe('IN_STOCK');
  });

  it('extracts specs from HTML specification tables and dl lists when JSON-LD additionalProperty is absent', () => {
    const html = `
      <html>
        <head>
          <script type="application/ld+json">
          {
            "@type": "Product",
            "name": "Nothing Phone (2a)",
            "brand": { "@type": "Brand", "name": "Nothing" },
            "offers": { "price": "28499", "priceCurrency": "BDT" }
          }
          </script>
        </head>
        <body>
          <table>
            <tr><th>Display</th><td>6.7" 120Hz AMOLED</td></tr>
            <tr><td>Chipset</td><td>MediaTek Dimensity 7200 Pro</td></tr>
          </table>
          <dl>
            <dt>Battery</dt><dd>5000 mAh, 45W</dd>
          </dl>
        </body>
      </html>
    `;
    const parsed = parseJsonLdProductPage({
      html,
      url: 'https://shop.example.com/p/nothing-phone-2a',
      sourceId: SOURCE_ID,
      defaultCountry: 'BD',
      defaultCurrency: 'BDT',
      sellerNameFallback: 'Example Shop',
    });

    expect(parsed?.specs).toEqual([
      { key: 'display', rawText: '6.7" 120Hz AMOLED' },
      { key: 'chipset', rawText: 'MediaTek Dimensity 7200 Pro' },
      { key: 'battery', rawText: '5000 mAh, 45W' },
    ]);
  });

  it('extracts specs from <li>Key: Value</li> lists when tables and dl lists are absent', () => {
    const html = `
      <html>
        <head>
          <script type="application/ld+json">
          {
            "@type": "Product",
            "name": "Nothing Phone (2a) 5G",
            "brand": { "@type": "Brand", "name": "Nothing" },
            "offers": { "price": "28499", "priceCurrency": "BDT" }
          }
          </script>
        </head>
        <body>
          <ul>
            <li>Display: 6.7-inch AMOLED 120Hz</li>
            <li>Processor: Dimensity 7200 Pro</li>
            <li>RAM: 8GB / 12GB</li>
            <li>Branch 1: Jamuna Future Park, Dhaka</li>
            <li>Free Nationwide Delivery: Available</li>
            <li>100% Authentic Products: Guaranteed</li>
          </ul>
        </body>
      </html>
    `;
    const parsed = parseJsonLdProductPage({
      html,
      url: 'https://shop.example.com/p/nothing-phone-2a',
      sourceId: SOURCE_ID,
      defaultCountry: 'BD',
      defaultCurrency: 'BDT',
      sellerNameFallback: 'Example Shop',
    });

    expect(parsed?.specs).toEqual([
      { key: 'display', rawText: '6.7-inch AMOLED 120Hz' },
      { key: 'processor', rawText: 'Dimensity 7200 Pro' },
      { key: 'ram', rawText: '8GB / 12GB' },
    ]);
  });
});
