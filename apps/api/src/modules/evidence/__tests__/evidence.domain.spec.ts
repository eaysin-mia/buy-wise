import { Test } from '@nestjs/testing';
import type { EvidenceDto } from '@buywise/dtos/evidence';
import type { ClientSession } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { TransactionService } from '#infra/database/transaction.service.js';
import { AdminAuditLogService } from '#modules/admin/domain/admin-audit-log.service.js';
import { ProductVariantRepository } from '#modules/catalog/repositories/product-variant/product-variant.repository.js';
import { ProductRepository } from '#modules/catalog/repositories/product/product.repository.js';
import { EvidenceDomain } from '../domain/evidence.domain.js';
import { resolveSpecsFromEvidence } from '../domain/spec-resolver.js';
import { EvidenceRepository } from '../repositories/evidence/evidence.repository.js';

function makeEvidence(overrides: Partial<EvidenceDto> = {}): EvidenceDto {
  return {
    id: '507f1f77bcf86cd799439011',
    subject: 'SPECIFICATION',
    subjectKey: 'battery_life_hours',
    productId: '507f1f77bcf86cd799439012',
    sourceId: '507f1f77bcf86cd799439013',
    sourceType: 'MANUFACTURER',
    url: 'https://example.com/specs',
    claimKind: 'SOURCE_CLAIM',
    claim: '30 hours battery life',
    value: {
      type: 'NUMBER',
      number: 30,
      unit: 'hours',
      rawText: '30 hrs',
      normalizedNumber: 30,
      normalizedUnit: 'hours',
    },
    confidence: 0.9,
    status: 'ACTIVE',
    observedAt: '2026-01-01T00:00:00.000Z',
    extractedBy: 'PARSER',
    dedupeKey: 'abc',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('resolveSpecsFromEvidence', () => {
  it('marks spec VERIFIED when independent sources agree', () => {
    const specs = resolveSpecsFromEvidence([
      makeEvidence({ id: '1', sourceId: 's1', claimKind: 'SOURCE_CLAIM' }),
      makeEvidence({
        id: '2',
        sourceId: 's2',
        sourceType: 'PROFESSIONAL_REVIEW',
        claimKind: 'INDEPENDENT_MEASUREMENT',
      }),
    ]);

    expect(specs).toHaveLength(1);
    expect(specs[0]?.status).toBe('VERIFIED');
    expect(specs[0]?.valueNumber).toBe(30);
  });

  it('marks spec CONFLICTING and preserves claimed and measured when sources disagree', () => {
    const specs = resolveSpecsFromEvidence([
      makeEvidence({
        id: '1',
        sourceId: 's1',
        claimKind: 'SOURCE_CLAIM',
        value: {
          type: 'NUMBER',
          number: 30,
          unit: 'hours',
          rawText: '30 hrs',
          normalizedNumber: 30,
        },
      }),
      makeEvidence({
        id: '2',
        sourceId: 's2',
        sourceType: 'PROFESSIONAL_REVIEW',
        claimKind: 'INDEPENDENT_MEASUREMENT',
        value: {
          type: 'NUMBER',
          number: 24,
          unit: 'hours',
          rawText: '24 hrs',
          normalizedNumber: 24,
        },
      }),
    ]);

    expect(specs[0]?.status).toBe('CONFLICTING');
    expect(specs[0]?.claimed?.valueNumber).toBe(30);
    expect(specs[0]?.measured?.valueNumber).toBe(24);
  });

  it('marks spec UNVERIFIED when only AI_DERIVED evidence exists', () => {
    const specs = resolveSpecsFromEvidence([
      makeEvidence({ claimKind: 'AI_DERIVED' }),
    ]);
    expect(specs[0]?.status).toBe('UNVERIFIED');
  });
});

describe('EvidenceDomain', () => {
  it('retracts evidence, logs EVIDENCE_RETRACT audit, and re-resolves product specs', async () => {
    const ev = makeEvidence();
    const updateResolvedSpecs = vi.fn(async () => null);
    const record = vi.fn(async () => ({
      id: 'audit-1',
      actorUserId: 'editor-1',
      action: 'EVIDENCE_RETRACT' as const,
      targetType: 'EVIDENCE' as const,
      targetId: ev.id,
      summary: 'Retracted',
      createdAt: '2026-01-01T00:00:00.000Z',
    }));

    const moduleRef = await Test.createTestingModule({
      providers: [
        EvidenceDomain,
        {
          provide: EvidenceRepository,
          useValue: {
            findById: vi.fn(async () => ev),
            retractById: vi.fn(async () => ({
              ...ev,
              status: 'RETRACTED' as const,
            })),
            findActiveSpecsForProduct: vi.fn(async () => []),
          },
        },
        { provide: ProductRepository, useValue: { updateResolvedSpecs } },
        { provide: ProductVariantRepository, useValue: {} },
        { provide: AdminAuditLogService, useValue: { record } },
        {
          provide: TransactionService,
          useValue: {
            withTransaction: vi.fn(
              async <T>(fn: (s: ClientSession) => Promise<T>) =>
                fn({} as ClientSession),
            ),
          },
        },
      ],
    }).compile();

    const domain = moduleRef.get(EvidenceDomain);
    const retracted = await domain.retractEvidence(
      ev.id,
      'Incorrect spec sheet',
      'editor-1',
    );

    expect(retracted.status).toBe('RETRACTED');
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'EVIDENCE_RETRACT',
        targetId: ev.id,
      }),
      expect.anything(),
    );
    expect(updateResolvedSpecs).toHaveBeenCalledWith(
      ev.productId,
      [],
      expect.anything(),
    );
  });
});
