import { describe, expect, it } from 'vitest';
import {
  EvidenceGateService,
  UNVERIFIED_CLAIM_FALLBACK,
} from '../domain/evidence-gate.service.js';

describe('EvidenceGateService', () => {
  const gate = new EvidenceGateService();

  it('marks claims without valid evidenceId as UNVERIFIED', () => {
    const validIds = new Set(['ev-1']);
    const report = gate.applyReportGate(
      {
        verdict: 'BUY_NOW',
        summary: 'Strong battery life',
        fitFor: [
          {
            text: 'Travelers needing long battery',
            evidenceIds: ['ev-1'],
            support: 'VERIFIED',
          },
        ],
        avoidIf: [
          {
            text: 'Hallucinated claim with unknown ID',
            evidenceIds: ['ev-missing'],
            support: 'VERIFIED',
          },
        ],
        tradeOffs: [
          {
            text: 'No evidence ID at all',
            evidenceIds: [],
            support: 'VERIFIED',
          },
        ],
        sections: [
          {
            title: 'Display',
            claims: [
              {
                text: '120Hz OLED panel',
                evidenceIds: ['ev-1', 'ev-fake'],
                support: 'VERIFIED',
              },
            ],
          },
        ],
      },
      validIds,
    );

    expect(report.fitFor[0]).toEqual({
      text: 'Travelers needing long battery',
      evidenceIds: ['ev-1'],
      support: 'VERIFIED',
    });
    expect(report.avoidIf[0]).toEqual({
      text: UNVERIFIED_CLAIM_FALLBACK,
      evidenceIds: [],
      support: 'UNVERIFIED',
    });
    expect(report.tradeOffs[0]).toEqual({
      text: UNVERIFIED_CLAIM_FALLBACK,
      evidenceIds: [],
      support: 'UNVERIFIED',
    });
    expect(report.sections[0]?.claims[0]).toEqual({
      text: '120Hz OLED panel',
      evidenceIds: ['ev-1'],
      support: 'VERIFIED',
    });
  });

  it('injects verified numbers from DB records without trusting prose', () => {
    const result = gate.injectVerifiedNumbers(
      'Lowest price is {{lowestPrice}} across {{offerCount}} offers.',
      { lowestPrice: 'BDT 45,000', offerCount: 4 },
    );

    expect(result).toBe('Lowest price is BDT 45,000 across 4 offers.');
  });
});
