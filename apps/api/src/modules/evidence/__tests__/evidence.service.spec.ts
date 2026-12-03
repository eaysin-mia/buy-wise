import { Test } from '@nestjs/testing';
import type { EvidenceDto } from '@buywise/dtos/evidence';
import { describe, expect, it, vi } from 'vitest';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { AdminAuditLogService } from '#modules/admin/application/admin-audit-log.service.js';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { EvidenceService } from '../application/evidence.service.js';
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

describe('EvidenceService', () => {
  const fakeTx: TransactionContext = { __txBrand: 'TransactionContext' };

  it('retracts evidence, logs EVIDENCE_RETRACT audit, and re-resolves product specs', async () => {
    const ev = makeEvidence();
    const updateProductResolvedSpecs = vi.fn(async () => null);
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
        EvidenceService,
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
        {
          provide: CatalogService,
          useValue: { updateProductResolvedSpecs },
        },
        { provide: AdminAuditLogService, useValue: { record } },
        {
          provide: TransactionService,
          useValue: {
            withTransaction: vi.fn(
              async <T>(fn: (tx: TransactionContext) => Promise<T>) =>
                fn(fakeTx),
            ),
          },
        },
      ],
    }).compile();

    const service = moduleRef.get(EvidenceService);
    const retracted = await service.retractEvidence(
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
      fakeTx,
    );
    expect(updateProductResolvedSpecs).toHaveBeenCalledWith(
      ev.productId,
      [],
      fakeTx,
    );
  });

  it('records spec batch inside caller TransactionContext and recomputes specs once per affected target', async () => {
    const productId = '507f1f77bcf86cd799439012';
    const upsertWithSupersession = vi
      .fn()
      .mockResolvedValueOnce({
        evidence: makeEvidence({ id: 'ev-1', subjectKey: 'battery_life' }),
        changed: true,
      })
      .mockResolvedValueOnce({
        evidence: makeEvidence({ id: 'ev-2', subjectKey: 'display_type' }),
        changed: true,
      });
    const updateProductResolvedSpecs = vi.fn(async () => null);
    const withTransaction = vi.fn();

    const moduleRef = await Test.createTestingModule({
      providers: [
        EvidenceService,
        {
          provide: EvidenceRepository,
          useValue: {
            upsertWithSupersession,
            findActiveSpecsForProduct: vi.fn(async () => [
              makeEvidence({ id: 'ev-1', subjectKey: 'battery_life' }),
            ]),
          },
        },
        {
          provide: CatalogService,
          useValue: { updateProductResolvedSpecs },
        },
        { provide: AdminAuditLogService, useValue: {} },
        {
          provide: TransactionService,
          useValue: { withTransaction },
        },
      ],
    }).compile();

    const service = moduleRef.get(EvidenceService);
    const results = await service.recordSpecEvidenceBatch(
      [
        {
          subject: 'SPECIFICATION',
          subjectKey: 'battery_life',
          productId,
          sourceId: '507f1f77bcf86cd799439013',
          sourceType: 'MANUFACTURER',
          url: 'https://example.com/specs',
          claimKind: 'SOURCE_CLAIM',
          claim: '30h',
          confidence: 0.9,
          extractedBy: 'PARSER',
        },
        {
          subject: 'SPECIFICATION',
          subjectKey: 'display_type',
          productId,
          sourceId: '507f1f77bcf86cd799439013',
          sourceType: 'MANUFACTURER',
          url: 'https://example.com/specs',
          claimKind: 'SOURCE_CLAIM',
          claim: 'OLED',
          confidence: 0.9,
          extractedBy: 'PARSER',
        },
      ],
      fakeTx,
    );

    expect(results).toHaveLength(2);
    expect(withTransaction).not.toHaveBeenCalled();
    expect(updateProductResolvedSpecs).toHaveBeenCalledTimes(1);
    expect(updateProductResolvedSpecs).toHaveBeenCalledWith(
      productId,
      expect.any(Array),
      fakeTx,
    );
  });

  it('aborts spec batch without recomputing specs if a write fails inside the transaction', async () => {
    const productId = '507f1f77bcf86cd799439012';
    const upsertWithSupersession = vi
      .fn()
      .mockResolvedValueOnce({
        evidence: makeEvidence({ id: 'ev-1' }),
        changed: true,
      })
      .mockRejectedValueOnce(new Error('DB write failure'));
    const updateProductResolvedSpecs = vi.fn(async () => null);

    const moduleRef = await Test.createTestingModule({
      providers: [
        EvidenceService,
        {
          provide: EvidenceRepository,
          useValue: { upsertWithSupersession },
        },
        {
          provide: CatalogService,
          useValue: { updateProductResolvedSpecs },
        },
        { provide: AdminAuditLogService, useValue: {} },
        {
          provide: TransactionService,
          useValue: {
            withTransaction: vi.fn(
              async <T>(fn: (tx: TransactionContext) => Promise<T>) =>
                fn(fakeTx),
            ),
          },
        },
      ],
    }).compile();

    const service = moduleRef.get(EvidenceService);
    await expect(
      service.recordSpecEvidenceBatch([
        {
          subject: 'SPECIFICATION',
          subjectKey: 'battery_life',
          productId,
          sourceId: '507f1f77bcf86cd799439013',
          sourceType: 'MANUFACTURER',
          url: 'https://example.com/specs',
          claimKind: 'SOURCE_CLAIM',
          claim: '30h',
          confidence: 0.9,
          extractedBy: 'PARSER',
        },
        {
          subject: 'SPECIFICATION',
          subjectKey: 'display_type',
          productId,
          sourceId: '507f1f77bcf86cd799439013',
          sourceType: 'MANUFACTURER',
          url: 'https://example.com/specs',
          claimKind: 'SOURCE_CLAIM',
          claim: 'OLED',
          confidence: 0.9,
          extractedBy: 'PARSER',
        },
      ]),
    ).rejects.toThrow('DB write failure');

    expect(updateProductResolvedSpecs).not.toHaveBeenCalled();
  });

  it('forwards findEvidenceByIds to EvidenceRepository.findByIds', async () => {
    const ev = makeEvidence();
    const findByIds = vi.fn(async () => [ev]);

    const moduleRef = await Test.createTestingModule({
      providers: [
        EvidenceService,
        { provide: EvidenceRepository, useValue: { findByIds } },
        { provide: CatalogService, useValue: {} },
        { provide: AdminAuditLogService, useValue: {} },
        { provide: TransactionService, useValue: {} },
      ],
    }).compile();

    const service = moduleRef.get(EvidenceService);
    const items = await service.findEvidenceByIds([ev.id]);
    expect(findByIds).toHaveBeenCalledWith([ev.id]);
    expect(items).toEqual([ev]);
  });
});
