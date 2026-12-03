import {
  FollowUpOutputSchema,
  QueryIntentSchema,
  ResearchSynthesizerOutputSchema,
} from '@buywise/dtos/ai';
import { describe, expect, it } from 'vitest';
import { FOLLOW_UP_SYSTEM_PROMPT } from '../prompts/follow-up.prompt.js';
import { QUERY_PARSER_SYSTEM_PROMPT } from '../prompts/query-parser.prompt.js';
import { RESEARCH_SYNTHESIZER_SYSTEM_PROMPT } from '../prompts/research-synthesizer.prompt.js';

describe('AI Prompt Contract Alignment', () => {
  it('aligns QUERY_PARSER_SYSTEM_PROMPT field names with QueryIntentSchema', () => {
    for (const key of [
      '"categoryText"',
      '"brandNames"',
      '"productNames"',
      '"budget"',
      '"country"',
      '"usage"',
      '"requirements"',
      '"priorities"',
      '"parseConfidence"',
    ]) {
      expect(QUERY_PARSER_SYSTEM_PROMPT).toContain(key);
    }

    const parsed = QueryIntentSchema.safeParse({
      categoryText: 'laptops',
      brandNames: ['Lenovo'],
      productNames: [],
      budget: { maxMinor: 100000, currency: 'USD' },
      country: 'BD',
      usage: ['Docker'],
      requirements: [
        {
          key: 'ram_gb',
          label: '16GB RAM',
          type: 'HARD_CONSTRAINT',
          value: 16,
        },
      ],
      priorities: [{ attribute: 'battery', level: 'HIGH' }],
      parseConfidence: 0.9,
    });
    expect(parsed.success).toBe(true);
  });

  it('aligns RESEARCH_SYNTHESIZER_SYSTEM_PROMPT keys and ClaimSupport literals with ResearchSynthesizerOutputSchema', () => {
    for (const token of [
      '"verdict"',
      '"sections"',
      '"fit"',
      '"key"',
      '"body"',
      '"SUPPORTED" | "PARTIAL" | "UNVERIFIED"',
      '"passed"',
      '"tradeoffs"',
    ]) {
      expect(RESEARCH_SYNTHESIZER_SYSTEM_PROMPT).toContain(token);
    }
    expect(RESEARCH_SYNTHESIZER_SYSTEM_PROMPT).not.toContain('"VERIFIED"');

    const parsed = ResearchSynthesizerOutputSchema.safeParse({
      verdict: 'BUY_NOW',
      sections: [
        {
          key: 'EXECUTIVE_SUMMARY',
          title: 'Summary',
          body: 'Verified overview.',
          claims: [
            {
              text: 'Rated 24h battery life',
              support: 'SUPPORTED',
              claimKind: 'INDEPENDENT_MEASUREMENT',
              evidenceIds: ['65f1a2b3c4d5e6f7a8b9c0d1'],
            },
          ],
        },
      ],
      fit: [
        {
          productId: '65f1a2b3c4d5e6f7a8b9c0d2',
          variantId: '65f1a2b3c4d5e6f7a8b9c0d3',
          rank: 1,
          passed: [
            {
              label: 'Within budget',
              evidenceIds: ['65f1a2b3c4d5e6f7a8b9c0d1'],
            },
          ],
          tradeoffs: [],
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it('aligns FOLLOW_UP_SYSTEM_PROMPT keys and ClaimSupport literals with FollowUpOutputSchema', () => {
    for (const token of [
      '"answer"',
      '"evidenceIds"',
      '"claims"',
      '"SUPPORTED" | "PARTIAL" | "UNVERIFIED"',
    ]) {
      expect(FOLLOW_UP_SYSTEM_PROMPT).toContain(token);
    }
    expect(FOLLOW_UP_SYSTEM_PROMPT).not.toContain('"VERIFIED"');

    const parsed = FollowUpOutputSchema.safeParse({
      answer: 'Battery lasts up to 24 hours per independent measurements.',
      evidenceIds: ['65f1a2b3c4d5e6f7a8b9c0d1'],
      claims: [
        {
          text: 'Battery lasts up to 24 hours.',
          support: 'SUPPORTED',
          claimKind: 'INDEPENDENT_MEASUREMENT',
          evidenceIds: ['65f1a2b3c4d5e6f7a8b9c0d1'],
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });
});
