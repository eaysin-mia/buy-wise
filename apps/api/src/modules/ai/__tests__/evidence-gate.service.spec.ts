import { describe, expect, it } from 'vitest';
import {
  EvidenceGateService,
  UNVERIFIED_CLAIM_FALLBACK,
} from '../domain/evidence-gate.service.js';

describe('EvidenceGateService', () => {
  const gate = new EvidenceGateService();

  it('marks claims without valid evidenceId as UNVERIFIED and enforces SUPPORTED on cited claims', () => {
    const validIds = new Set(['ev-1']);
    const report = gate.applyReportGate(
      {
        verdict: 'BUY_NOW',
        sections: [
          {
            key: 'EXECUTIVE_SUMMARY',
            title: 'Summary',
            body: 'Strong battery life',
            claims: [
              {
                text: '120Hz OLED panel',
                evidenceIds: ['ev-1', 'ev-fake'],
                support: 'SUPPORTED',
                claimKind: 'INDEPENDENT_MEASUREMENT',
              },
              {
                text: 'Hallucinated claim with unknown ID',
                evidenceIds: ['ev-missing'],
                support: 'SUPPORTED',
                claimKind: 'AI_DERIVED',
              },
            ],
          },
        ],
        fit: [
          {
            productId: 'prod-1',
            variantId: 'var-1',
            rank: 1,
            passed: [{ label: 'Within budget', evidenceIds: ['ev-1'] }],
            tradeoffs: [{ label: 'Unverified weight', evidenceIds: ['ev-x'] }],
          },
        ],
      },
      validIds,
    );

    expect(report.sections[0]?.claims[0]).toEqual({
      text: '120Hz OLED panel',
      evidenceIds: ['ev-1'],
      support: 'SUPPORTED',
      claimKind: 'INDEPENDENT_MEASUREMENT',
    });
    expect(report.sections[0]?.claims[1]).toEqual({
      text: UNVERIFIED_CLAIM_FALLBACK,
      evidenceIds: [],
      support: 'UNVERIFIED',
      claimKind: 'AI_DERIVED',
    });
    expect(report.fit[0]?.tradeoffs[0]).toEqual({
      label: UNVERIFIED_CLAIM_FALLBACK,
      evidenceIds: [],
    });
  });

  it('injects verified numbers and scrubs unresolved placeholders and unverified section bodies', () => {
    const validIds = new Set(['ev-1']);
    const report = gate.applyReportGate(
      {
        verdict: 'BUY_NOW',
        sections: [
          {
            key: 'CURRENT_PRICES',
            title: 'Prices',
            body: 'Lowest is {{lowestPrice}} (was {{missingKey}}).',
            claims: [
              {
                text: 'In stock',
                evidenceIds: ['ev-1'],
                support: 'SUPPORTED',
                claimKind: 'SYSTEM_OBSERVATION',
              },
            ],
          },
          {
            key: 'WARRANTY',
            title: 'Warranty',
            body: '2-year global warranty',
            claims: [
              {
                text: '2-year global warranty',
                evidenceIds: ['ev-unknown'],
                support: 'SUPPORTED',
                claimKind: 'SOURCE_CLAIM',
              },
            ],
          },
        ],
        fit: [],
      },
      validIds,
      { lowestPrice: 'BDT 45,000' },
    );

    expect(report.sections[0]?.body).toBe(
      `Lowest is BDT 45,000 (was ${UNVERIFIED_CLAIM_FALLBACK}).`,
    );
    expect(report.sections[1]?.body).toBe(UNVERIFIED_CLAIM_FALLBACK);
  });

  it('injects verified numbers from DB records without trusting prose', () => {
    const result = gate.injectVerifiedNumbers(
      'Lowest price is {{lowestPrice}} across {{offerCount}} offers.',
      { lowestPrice: 'BDT 45,000', offerCount: 4 },
    );

    expect(result).toBe('Lowest price is BDT 45,000 across 4 offers.');
  });
});
