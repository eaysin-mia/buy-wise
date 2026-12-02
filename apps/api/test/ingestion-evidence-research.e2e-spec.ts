import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CreateEvidenceDto, EvidenceDto } from '@buywise/dtos/evidence';
import type { ResearchReportDto } from '@buywise/dtos/research';
import type { RequestWithSession } from '#infra/auth/auth.decorators.js';
import { TransactionService } from '#infra/database/transaction.service.js';
import { configureApp } from '#infra/http/configure-app.js';
import { HttpExceptionFilter } from '#infra/http/http-exception.filter.js';
import { SafeFetcher } from '#infra/safe-fetcher.service.js';
import { AdminAuditLogService } from '#modules/admin/application/admin-audit-log.service.js';
import { AiService } from '#modules/ai/application/ai.service.js';
import {
  LLM_FALLBACK_PORT,
  LLM_PRIMARY_PORT,
  type GenerateArgs,
  type GenerateResult,
  type LlmPort,
} from '#modules/ai/llm/llm.port.js';
import { LlmRouterService } from '#modules/ai/llm/llm.router.js';
import { EmbeddingRepository } from '#modules/ai/repositories/embedding.repository.js';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { EvidenceService } from '#modules/evidence/application/evidence.service.js';
import { EvidenceRepository } from '#modules/evidence/repositories/evidence/evidence.repository.js';
import { SourcesService } from '#modules/ingestion/application/sources.service.js';
import { ListingsService } from '#modules/listings/application/listings.service.js';
import { EntityMatchingService } from '#modules/matching/application/entity-matching.service.js';
import { IngestUrlUseCase } from '#modules/matching/application/ingest-url.use-case.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import { ResearchService } from '#modules/research/application/research.service.js';
import { ResearchController } from '#modules/research/research.controller.js';

const PRODUCT_ID = '65f1a2b3c4d5e6f7a8b9c010';
const VARIANT_ID = '65f1a2b3c4d5e6f7a8b9c011';
const SOURCE_ID = '65f1a2b3c4d5e6f7a8b9c012';
const SELLER_ID = '65f1a2b3c4d5e6f7a8b9c013';
const LISTING_ID = '65f1a2b3c4d5e6f7a8b9c014';
const SESSION_ID = '65f1a2b3c4d5e6f7a8b9c015';
const REPORT_ID = '65f1a2b3c4d5e6f7a8b9c016';

describe('Ingestion -> Evidence -> Research Report (E2E)', () => {
  let app: NestExpressApplication;
  let ingestUrlUseCase: IngestUrlUseCase;
  let aiService: AiService;

  const evidenceStore: EvidenceDto[] = [];
  let ingestedLowestPriceMinor = 0;

  const htmlFixture = `
    <!doctype html>
    <html>
      <head>
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@type": "Product",
            "name": "Sony WH-1000XM5 Wireless Headphones",
            "brand": { "@type": "Brand", "name": "Sony" },
            "sku": "WH1000XM5-BLK",
            "additionalProperty": [
              {
                "@type": "PropertyValue",
                "name": "Battery Life",
                "value": "30 hours"
              }
            ],
            "offers": {
              "@type": "Offer",
              "priceCurrency": "BDT",
              "price": "34990",
              "availability": "https://schema.org/InStock"
            }
          }
        </script>
      </head>
      <body><h1>Sony WH-1000XM5</h1></body>
    </html>
  `;

  beforeAll(async () => {
    const fakeTx = {} as never;
    const mockTxService = {
      withTransaction: vi.fn(
        async <T>(fn: (tx: never) => Promise<T>): Promise<T> => fn(fakeTx),
      ),
    };

    const mockSafeFetcher = {
      fetch: vi.fn().mockResolvedValue({
        status: 200,
        finalUrl: 'https://example-store.com/sony-wh1000xm5',
        contentType: 'text/html',
        text: htmlFixture,
      }),
    };

    const mockSourcesService = {
      findActiveByHostname: vi.fn().mockResolvedValue({
        id: SOURCE_ID,
        name: 'Example Store',
        domain: 'example-store.com',
        type: 'RETAILER',
        trust: {
          SPECIFICATION: 0.85,
          PRICE: 0.9,
          REVIEW: 0.7,
        },
        policy: {
          respectsRobotsTxt: true,
          rateLimitPerMinute: 30,
        },
        affiliate: {
          enabled: false,
        },
      }),
      recordRun: vi.fn().mockResolvedValue(undefined),
      recordRunOutcome: vi.fn().mockResolvedValue(undefined),
    };

    const mockEntityMatching = {
      matchCandidate: vi.fn().mockResolvedValue({
        rejected: false,
        productId: PRODUCT_ID,
        variantId: VARIANT_ID,
        result: 'EXACT_MATCH',
        state: 'AUTO_MATCHED',
        method: 'SKU',
        confidence: 0.98,
        reasons: ['SKU matched'],
        candidateVariantIds: [VARIANT_ID],
        flags: [],
      }),
    };

    const mockListingsService = {
      findOrCreateSellerForSource: vi.fn().mockResolvedValue({
        id: SELLER_ID,
      }),
      findByListingKey: vi.fn().mockResolvedValue(null),
      allocateListingId: vi.fn().mockReturnValue(LISTING_ID),
      upsertIngestedListing: vi.fn().mockImplementation(async (input) => {
        ingestedLowestPriceMinor = input.current.priceMinor;
        return { id: input.id };
      }),
    };

    const mockPricesService = {
      recordObservationIfChanged: vi.fn().mockResolvedValue({
        recorded: true,
        check: {
          shouldUpdateListingCurrent: true,
        },
      }),
    };

    const mockEvidenceRepo = {
      upsertWithSupersession: vi.fn(async (dto: CreateEvidenceDto) => {
        const nowIso = new Date().toISOString();
        const created: EvidenceDto = {
          id: `65f1a2b3c4d5e6f7a8b9d${String(evidenceStore.length + 1).padStart(3, '0')}`,
          subject: dto.subject,
          subjectKey: dto.subjectKey,
          productId: dto.productId,
          variantId: dto.variantId,
          sellerId: dto.sellerId,
          listingId: dto.listingId,
          sourceId: dto.sourceId,
          sourceType: dto.sourceType,
          url: dto.url,
          title: dto.title,
          claimKind: dto.claimKind,
          claim: dto.claim,
          value: dto.value,
          confidence: dto.confidence,
          status: 'ACTIVE',
          observedAt: dto.observedAt ?? nowIso,
          dedupeKey: `${dto.subject}:${dto.subjectKey}:${evidenceStore.length + 1}`,
          snapshot: dto.snapshot,
          extractedBy: dto.extractedBy,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        evidenceStore.push(created);
        return { evidence: created, changed: true };
      }),
      findActiveSpecsForProduct: vi.fn(async () => evidenceStore),
      findByIds: vi.fn(async (ids: string[]) =>
        evidenceStore.filter((item) => ids.includes(item.id)),
      ),
    };

    const mockCatalogService = {
      updateVariantResolvedSpecs: vi.fn().mockResolvedValue(undefined),
      updateProductResolvedSpecs: vi.fn().mockResolvedValue(undefined),
    };

    const mockPrimaryLlm: LlmPort = {
      name: 'gemini',
      isConfigured: () => true,
      async generate<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>> {
        const verifiedEvidenceId =
          evidenceStore[0]?.id ?? '65f1a2b3c4d5e6f7a8b9d001';
        const data = args.schema.parse({
          verdict: 'BUY_NOW',
          sections: [
            {
              key: 'EXECUTIVE_SUMMARY',
              title: 'Executive Summary',
              body: 'Lowest verified price is {{money:l1}}.',
              claims: [
                {
                  text: 'Battery Life: 30 hours',
                  claimKind: 'SOURCE_CLAIM',
                  support: 'SUPPORTED',
                  evidenceIds: [verifiedEvidenceId],
                },
                {
                  text: 'Unverified marketing claim without citation',
                  claimKind: 'AI_DERIVED',
                  support: 'SUPPORTED',
                  evidenceIds: ['65f1a2b3c4d5e6f7a8b9e999'],
                },
              ],
            },
          ],
          fit: [
            {
              productId: PRODUCT_ID,
              variantId: VARIANT_ID,
              rank: 1,
              passed: [
                {
                  label: 'Verified spec evidence recorded',
                  evidenceIds: [verifiedEvidenceId],
                },
              ],
              tradeoffs: [],
            },
          ],
        });
        return {
          modelInfo: {
            provider: 'gemini',
            model: 'gemini-2.5-flash',
            promptVersion: args.promptVersion,
          },
          data,
        };
      },
      embed: vi.fn(),
    };

    const mockFallbackLlm: LlmPort = {
      name: 'openrouter',
      isConfigured: () => false,
      generate: vi.fn(),
      embed: vi.fn(),
    };

    const mockResearchService = {
      getReport: vi.fn(async (): Promise<ResearchReportDto> => {
        const validIds = new Set(evidenceStore.map((item) => item.id));
        const { data: gated, modelInfo } = await aiService.synthesizeReport(
          {
            mode: 'PRODUCT',
            rawInput: 'Sony WH-1000XM5',
            country: 'BD',
            currency: 'BDT',
            products: [],
            listings: [],
            priceSummaries: [],
            evidence: evidenceStore,
          },
          validIds,
          { 'money:l1': ingestedLowestPriceMinor },
        );

        const nowIso = new Date().toISOString();
        return {
          id: REPORT_ID,
          sessionId: SESSION_ID,
          userId: 'user-e2e-1',
          schemaVersion: 2,
          verdict: gated.verdict,
          blocks: (gated.sections ?? []).map((sec) => ({
            type: 'summary' as const,
            title: sec.title,
            body: sec.body,
            claims: sec.claims,
          })),
          notices: [],
          fit: gated.fit,
          priceSnapshot: [],
          sources: [],
          dataSnapshotAt: nowIso,
          staleAfter: nowIso,
          modelInfo,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      }),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [ResearchController],
      providers: [
        IngestUrlUseCase,
        EvidenceService,
        AiService,
        LlmRouterService,
        { provide: TransactionService, useValue: mockTxService },
        { provide: SafeFetcher, useValue: mockSafeFetcher },
        { provide: SourcesService, useValue: mockSourcesService },
        { provide: EntityMatchingService, useValue: mockEntityMatching },
        { provide: ListingsService, useValue: mockListingsService },
        { provide: PricesService, useValue: mockPricesService },
        { provide: EvidenceRepository, useValue: mockEvidenceRepo },
        { provide: CatalogService, useValue: mockCatalogService },
        {
          provide: AdminAuditLogService,
          useValue: { record: vi.fn().mockResolvedValue(undefined) },
        },
        { provide: EmbeddingRepository, useValue: {} },
        { provide: LLM_PRIMARY_PORT, useValue: mockPrimaryLlm },
        { provide: LLM_FALLBACK_PORT, useValue: mockFallbackLlm },
        { provide: ResearchService, useValue: mockResearchService },
        { provide: APP_FILTER, useClass: HttpExceptionFilter },
        {
          provide: APP_GUARD,
          useValue: {
            canActivate: (ctx: {
              switchToHttp: () => { getRequest: () => RequestWithSession };
            }) => {
              const req = ctx.switchToHttp().getRequest();
              req.authSession = {
                session: {
                  id: 'sess-e2e-1',
                  userId: 'user-e2e-1',
                  expiresAt: '2026-12-31T00:00:00.000Z',
                },
                user: {
                  id: 'user-e2e-1',
                  email: 'e2e@example.com',
                  emailVerified: true,
                  name: 'E2E User',
                  isAnonymous: false,
                },
              };
              return true;
            },
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app, { webOrigin: 'http://localhost:3000' });
    await app.init();

    ingestUrlUseCase = moduleRef.get(IngestUrlUseCase);
    aiService = moduleRef.get(AiService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('ingests JSON-LD page -> persists spec evidence -> serves Evidence-Gated report over HTTP', async () => {
    const ingested = await ingestUrlUseCase.ingestUrl({
      url: 'https://example-store.com/sony-wh1000xm5?utm_source=test',
      country: 'BD',
      currency: 'BDT',
    });

    expect(ingested.offer).not.toBeNull();
    expect(ingested.offer?.priceMinor).toBe(3499000);
    expect(evidenceStore.length).toBeGreaterThan(0);

    const res = await request(app.getHttpServer()).get(
      `/v1/research/${SESSION_ID}/report`,
    );

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.body.verdict).toBe('BUY_NOW');
    expect(res.body.blocks[0]?.body).toBe('Lowest verified price is 3499000.');
    expect(res.body.blocks[0]?.claims).toHaveLength(1);
    expect(res.body.blocks[0]?.claims[0]?.support).toBe('SUPPORTED');
    expect(res.body.blocks[0]?.claims[0]?.evidenceIds).toEqual([
      evidenceStore[0]?.id,
    ]);
  });

  it('rejects malformed session ObjectId on GET /v1/research/:id/report with 400 VALIDATION_ERROR', async () => {
    const res = await request(app.getHttpServer()).get(
      '/v1/research/not-an-object-id/report',
    );

    expect(res.status).toBe(400);
    expect(res.body.error?.code).toBe('VALIDATION_ERROR');
  });
});
