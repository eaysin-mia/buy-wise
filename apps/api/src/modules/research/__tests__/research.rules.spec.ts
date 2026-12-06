import type { QueryIntentDto } from '@buywise/dtos/ai';
import type { EvidenceDto } from '@buywise/dtos/evidence';
import type { ResearchSessionIntentDto } from '@buywise/dtos/research';
import type { SourceDto } from '@buywise/dtos/sources';
import { describe, expect, it } from 'vitest';
import {
  applyClarificationAnswers,
  buildClarificationsForQuery,
  buildFollowUpSearchQuery,
  buildReportBlocks,
  buildReportSourceCitations,
  buildVerifiedNumbersMap,
  collectReportEvidenceIds,
  computeReportNotices,
  extractUrlHostname,
  getPipelineModeConfig,
  isWithinFreshness,
  normalizeLeadingSlashCommand,
  PRICE_FRESHNESS_MS,
} from '../domain/research.rules.js';

function makeParsedIntent(
  overrides: Partial<QueryIntentDto> = {},
): QueryIntentDto {
  return {
    categoryText: null,
    brandNames: [],
    productNames: [],
    country: 'BD',
    usage: [],
    requirements: [],
    priorities: [],
    parseConfidence: 0.4,
    ...overrides,
  };
}

describe('research.rules (pure domain)', () => {
  it('generates skippable clarifications only for ambiguous NATURAL_LANGUAGE queries without attached products', () => {
    const ambiguous = buildClarificationsForQuery({
      inputType: 'NATURAL_LANGUAGE',
      rawInput: 'best laptop',
      parsedIntent: makeParsedIntent({ parseConfidence: 0.4 }),
      attachedProductIds: [],
      explicitRequirements: [],
    });
    expect(ambiguous.length).toBeGreaterThanOrEqual(1);
    expect(ambiguous.length).toBeLessThanOrEqual(3);

    expect(
      buildClarificationsForQuery({
        inputType: 'PRODUCT_NAME',
        rawInput: 'Sony WH-1000XM5',
        parsedIntent: makeParsedIntent({ parseConfidence: 0.4 }),
        attachedProductIds: [],
        explicitRequirements: [],
      }),
    ).toEqual([]);

    expect(
      buildClarificationsForQuery({
        inputType: 'NATURAL_LANGUAGE',
        rawInput: 'best one for travel',
        parsedIntent: makeParsedIntent({ parseConfidence: 0.4 }),
        attachedProductIds: ['65f1a2b3c4d5e6f7a8b9c001'],
        explicitRequirements: [],
      }),
    ).toEqual([]);

    expect(
      buildClarificationsForQuery({
        inputType: 'NATURAL_LANGUAGE',
        rawInput: 'Laptop for Docker under 1000 USD',
        parsedIntent: makeParsedIntent({
          categoryText: 'laptops',
          budget: { maxMinor: 100000, currency: 'USD' },
          usage: ['Docker'],
          priorities: [{ attribute: 'battery', level: 'HIGH' }],
          parseConfidence: 0.9,
        }),
        attachedProductIds: [],
        explicitRequirements: [],
      }),
    ).toEqual([]);

    expect(
      buildClarificationsForQuery({
        inputType: 'NATURAL_LANGUAGE',
        rawInput: 'unofficial phone kinle ki problem hobe?',
        parsedIntent: makeParsedIntent({ parseConfidence: 0.5 }),
        attachedProductIds: [],
        explicitRequirements: [],
      }),
    ).toEqual([]);
  });

  it('folds clarification answers into intent cleanly or preserves intent on skip', () => {
    const baseIntent: ResearchSessionIntentDto = {
      brandIds: [],
      brandNames: [],
      productIds: [],
      productNames: [],
      variantIds: [],
      country: 'BD',
      usage: [],
      requirements: [],
      priorities: [],
      parsedBy: {
        provider: 'gemini',
        model: 'gemini-2.0-flash',
        promptVersion: 'query-parser.v1',
      },
      parseConfidence: 0.5,
    };
    const questions = buildClarificationsForQuery({
      inputType: 'NATURAL_LANGUAGE',
      rawInput: 'best headphones',
      parsedIntent: makeParsedIntent(),
      attachedProductIds: [],
      explicitRequirements: [],
    });

    const skipped = applyClarificationAnswers({
      intent: baseIntent,
      clarifications: questions,
      answers: { budget: 'Mid-range' },
      skip: true,
    });
    expect(skipped.intent.requirements).toEqual([]);

    const answered = applyClarificationAnswers({
      intent: baseIntent,
      clarifications: questions,
      answers: {
        budget: 'Mid-range',
        primary_use: 'Work & productivity',
        priority: 'Value for money',
      },
      skip: false,
    });
    expect(answered.intent.usage).toContain('Work & productivity');
    expect(answered.intent.priorities[0]).toEqual({
      attribute: 'Value for money',
      level: 'HIGH',
    });
    expect(answered.intent.requirements[0]?.label).toBe('Mid-range');
  });

  it('validates freshness windows, extracts URL hostnames, and builds verified DB metrics and citations', () => {
    const nowMs = Date.UTC(2026, 11, 1, 12, 0, 0);
    expect(
      isWithinFreshness('2026-12-01T10:00:00.000Z', PRICE_FRESHNESS_MS, nowMs),
    ).toBe(true);
    expect(
      isWithinFreshness('2026-12-01T00:00:00.000Z', PRICE_FRESHNESS_MS, nowMs),
    ).toBe(false);

    expect(extractUrlHostname('https://Shop.Example.COM/product/1')).toBe(
      'shop.example.com',
    );
    expect(extractUrlHostname('ftp://invalid.com/file')).toBeNull();

    const ev: EvidenceDto = {
      id: '65f1a2b3c4d5e6f7a8b9c020',
      subject: 'SPECIFICATION',
      subjectKey: 'battery_life',
      productId: '65f1a2b3c4d5e6f7a8b9c021',
      sourceId: '65f1a2b3c4d5e6f7a8b9c022',
      sourceType: 'MANUFACTURER',
      url: 'https://shop.example.com/specs',
      claimKind: 'SOURCE_CLAIM',
      claim: '30h ANC playback',
      confidence: 0.9,
      status: 'ACTIVE',
      observedAt: '2026-12-01T10:00:00.000Z',
      extractedBy: 'PARSER',
      dedupeKey: 'k1',
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };

    const numbers = buildVerifiedNumbersMap({
      listings: [],
      priceSummaries: [],
      evidence: [ev],
      currency: 'BDT',
    });
    expect(numbers).toEqual({
      offer_count: 0,
      evidence_count: 1,
      spec_count: 1,
      'count:offers': 0,
      'count:evidence': 1,
      'count:specs': 1,
    });

    const sourceMap = new Map<string, SourceDto>([
      [
        '65f1a2b3c4d5e6f7a8b9c022',
        {
          id: '65f1a2b3c4d5e6f7a8b9c022',
          key: 'example-shop',
          name: 'Example Shop',
          type: 'RETAILER',
          domain: 'shop.example.com',
          baseUrl: 'https://shop.example.com',
          countries: ['BD'],
          ingestion: 'WEB_PAGE',
          adapterKey: 'example-shop',
          capabilities: ['PRODUCT'],
          trust: {},
          policy: {
            respectsRobotsTxt: true,
            rateLimitPerMinute: 10,
            storeFullText: false,
            maxExcerptChars: 500,
            imageRights: 'LINK_ONLY',
          },
          affiliate: { enabled: false },
          status: 'ACTIVE',
          health: { consecutiveFailures: 0 },
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    ]);

    const citations = buildReportSourceCitations([ev], sourceMap);
    expect(citations).toHaveLength(1);
    expect(citations[0]?.sourceName).toBe('Example Shop');

    const refIds = collectReportEvidenceIds({
      blocks: [
        {
          type: 'summary',
          title: 'Summary',
          body: 'Summary body',
          claims: [
            {
              text: 'Claim 1',
              support: 'SUPPORTED',
              claimKind: 'SOURCE_CLAIM',
              evidenceIds: [ev.id],
            },
          ],
        },
      ],
      fit: [],
    });
    expect(refIds).toEqual([ev.id]);
  });

  it('computes deterministic notices and builds typed report blocks', () => {
    const notices = computeReportNotices({
      listings: [],
      priceSummaries: [],
      evidence: [],
      requirements: [
        {
          key: 'anc',
          label: 'Active noise cancellation',
          type: 'HARD_CONSTRAINT',
          value: true,
        },
      ],
      fit: [],
    });

    expect(notices.map((n) => n.code)).toEqual([
      'NO_LOCAL_LISTINGS',
      'THIN_EVIDENCE',
      'HARD_CONSTRAINT_UNVERIFIED',
    ]);

    const blocks = buildReportBlocks({
      verdict: 'CONSIDER_ALTERNATIVES',
      sections: [
        {
          key: 'EXECUTIVE_SUMMARY',
          title: 'Executive Summary',
          body: 'Summary body',
          claims: [
            {
              text: 'Claim 1',
              support: 'SUPPORTED',
              claimKind: 'SOURCE_CLAIM',
              evidenceIds: ['507f1f77bcf86cd799439099'],
            },
          ],
        },
      ],
      fit: [],
      notices,
      needsCheck: ['Confirm local warranty coverage'],
      followups: ['Which alternative has the best mic quality?'],
    });

    expect(blocks.some((b) => b.type === 'notice')).toBe(true);
    expect(blocks.some((b) => b.type === 'verdict')).toBe(true);
    expect(blocks.some((b) => b.type === 'summary')).toBe(true);
    expect(blocks.some((b) => b.type === 'needs_check')).toBe(true);
    expect(blocks.some((b) => b.type === 'followups')).toBe(true);
    expect(
      collectReportEvidenceIds({
        blocks,
        fit: [],
      }),
    ).toEqual(['507f1f77bcf86cd799439099']);
  });

  it('builds grounded follow-up search queries for attribute vs new-product questions', () => {
    expect(
      buildFollowUpSearchQuery('Google Pixel 9 Pro', 'battery life?'),
    ).toBe('Google Pixel 9 Pro battery life?');
    expect(
      buildFollowUpSearchQuery('Google Pixel 9 Pro', 'OnePlus Nord CE5'),
    ).toBe('OnePlus Nord CE5');
    expect(
      buildFollowUpSearchQuery(
        'Google Pixel 9 Pro',
        'Pixel 9 Pro heating issues',
      ),
    ).toBe('Pixel 9 Pro heating issues');
  });

  it('emits VARIANT_UNCLEAR, SOURCE_PARTIAL, CANNOT_PREDICT, CANNOT_VERIFY notices and DEPENDS verdict condition', () => {
    const notices = computeReportNotices({
      rawInput: 'Should I wait for sale? Is it original?',
      listings: [],
      priceSummaries: [],
      evidence: [],
      requirements: [],
      fit: [],
      partialSourcesCount: 1,
    });

    expect(notices.map((n) => n.code)).toEqual(
      expect.arrayContaining([
        'NO_LOCAL_LISTINGS',
        'SOURCE_PARTIAL',
        'CANNOT_PREDICT',
        'CANNOT_VERIFY',
        'THIN_EVIDENCE',
      ]),
    );

    const blocks = buildReportBlocks({
      verdict: 'DEPENDS',
      condition: {
        text: 'Depends on whether you need one-cable Thunderbolt 4 charging.',
        support: 'SUPPORTED',
        claimKind: 'INDEPENDENT_MEASUREMENT',
        evidenceIds: ['507f1f77bcf86cd799439099'],
      },
      sections: [],
      fit: [],
      notices,
    });

    const verdictBlock = blocks.find((b) => b.type === 'verdict');
    expect(verdictBlock?.type).toBe('verdict');
    if (verdictBlock?.type === 'verdict') {
      expect(verdictBlock.verdict).toBe('DEPENDS');
      expect(verdictBlock.condition?.text).toContain('Thunderbolt 4');
    }
  });

  it('routes pipeline stages by mode via getPipelineModeConfig', () => {
    const quick = getPipelineModeConfig('QUICK');
    expect(quick.runReviews).toBe(false);
    expect(quick.runCommunity).toBe(false);
    expect(quick.runAlternatives).toBe(false);

    const compare = getPipelineModeConfig('COMPARE');
    expect(compare.runReviews).toBe(true);
    expect(compare.runCommunity).toBe(true);
    expect(compare.runAlternatives).toBe(true);

    const product = getPipelineModeConfig('PRODUCT');
    expect(product.runReviews).toBe(true);
    expect(product.runCommunity).toBe(true);
    expect(product.runAlternatives).toBe(true);

    const reqs = getPipelineModeConfig('REQUIREMENTS');
    expect(reqs.runReviews).toBe(true);
    expect(reqs.runCommunity).toBe(true);
    expect(reqs.runAlternatives).toBe(true);
  });

  it('normalizes accidental leading slash commands in normalizeLeadingSlashCommand', () => {
    expect(
      normalizeLeadingSlashCommand('/alternatives Sony WH-1000XM5', 'PRODUCT'),
    ).toEqual({
      rawInput: 'Sony WH-1000XM5',
      mode: 'ALTERNATIVES',
    });

    expect(normalizeLeadingSlashCommand('/quick XM5 price', 'PRODUCT')).toEqual(
      {
        rawInput: 'XM5 price',
        mode: 'QUICK',
      },
    );

    expect(
      normalizeLeadingSlashCommand('/prices Pixel 9 Pro', 'PRODUCT'),
    ).toEqual({
      rawInput: 'Pixel 9 Pro',
      mode: 'PRODUCT',
    });

    expect(normalizeLeadingSlashCommand('/alternatives', 'PRODUCT')).toEqual({
      rawInput: '/alternatives',
      mode: 'ALTERNATIVES',
    });

    expect(normalizeLeadingSlashCommand('Sony WH-1000XM5', 'PRODUCT')).toEqual({
      rawInput: 'Sony WH-1000XM5',
      mode: 'PRODUCT',
    });
  });
});
