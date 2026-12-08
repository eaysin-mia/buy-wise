import { Test } from '@nestjs/testing';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import type { ProductDto, ProductVariantDto } from '@buywise/dtos/catalog';
import type { PublicListingItemDto } from '@buywise/dtos/listings';
import type { UserPreferenceDto } from '@buywise/dtos/me';
import type {
  ActionProposalDto,
  ResearchMessageDto,
  ResearchSessionDto,
} from '@buywise/dtos/research';
import { describe, expect, it, vi } from 'vitest';
import { AiService } from '#modules/ai/application/ai.service.js';
import { AlertsService } from '#modules/alerts/application/alerts.service.js';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { IngestUrlUseCase } from '#modules/matching/application/ingest-url.use-case.js';
import { ListingsService } from '#modules/listings/application/listings.service.js';
import { MeService } from '#modules/me/application/me.service.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import { ResearchActionService } from '../application/research-action.service.js';
import { ResearchOrchestratorService } from '../application/research-orchestrator.service.js';
import {
  ResearchAccountRequiredError,
  ResearchStateConflictError,
} from '../domain/research.errors.js';
import { ResearchMessageRepository } from '../repositories/research-message/research-message.repository.js';
import { ResearchSessionRepository } from '../repositories/research-session/research-session.repository.js';

const NOW = '2026-12-06T00:00:00.000Z';
const SESSION_ID = '65f1a2b3c4d5e6f7a8b9c010';
const MESSAGE_ID = '65f1a2b3c4d5e6f7a8b9c020';
const PRODUCT_ID = '65f1a2b3c4d5e6f7a8b9c030';
const VARIANT_ID = '65f1a2b3c4d5e6f7a8b9c040';
const USER_ID = 'user-account-1';

function makeAuthSession(isAnonymous = false): AuthSessionDto {
  return {
    user: {
      id: isAnonymous ? 'guest-1' : USER_ID,
      email: isAnonymous ? 'guest@example.com' : 'user@example.com',
      emailVerified: !isAnonymous,
      name: 'User',
      role: 'user',
      isAnonymous,
      banned: false,
    },
    session: {
      id: 'sess-1',
      userId: isAnonymous ? 'guest-1' : USER_ID,
      expiresAt: NOW,
    },
  };
}

function makeSession(userId = USER_ID): ResearchSessionDto {
  return {
    id: SESSION_ID,
    userId,
    rawInput: 'Samsung Galaxy A55',
    inputType: 'PRODUCT_NAME',
    mode: 'PRODUCT',
    intent: {
      country: 'BD',
      requirements: [],
      priorities: [],
      brandIds: [],
      brandNames: ['Samsung'],
      productIds: [PRODUCT_ID],
      productNames: ['Samsung Galaxy A55'],
      variantIds: [VARIANT_ID],
      usage: [],
      parseConfidence: 0.9,
      parsedBy: {
        provider: 'openrouter',
        model: 'test',
        promptVersion: 'v1',
      },
    },
    productIds: [PRODUCT_ID],
    status: 'COMPLETED',
    stages: [],
    isShared: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function makeProduct(overrides: Partial<ProductDto> = {}): ProductDto {
  return {
    id: PRODUCT_ID,
    brandId: '65f1a2b3c4d5e6f7a8b9c002',
    categoryId: '65f1a2b3c4d5e6f7a8b9c003',
    name: 'Samsung Galaxy A55',
    normalizedName: 'samsung galaxy a55',
    slug: 'samsung-galaxy-a55',
    aliases: [],
    searchText: 'Samsung Galaxy A55',
    lifecycle: { stage: 'CURRENT' },
    images: [],
    specs: [],
    defaultVariantId: VARIANT_ID,
    variantCount: 1,
    freshness: {},
    refresh: { state: 'IDLE' },
    origin: 'ADMIN',
    status: 'ACTIVE',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeVariant(): ProductVariantDto {
  return {
    id: VARIANT_ID,
    productId: PRODUCT_ID,
    variantKey: 'default',
    label: 'Default',
    options: [],
    isDefault: true,
    isBundle: false,
    specOverrides: [],
    images: [],
    status: 'ACTIVE',
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function makePreference(email = false): UserPreferenceDto {
  return {
    id: '65f1a2b3c4d5e6f7a8b9c050',
    userId: USER_ID,
    country: 'BD',
    currency: 'BDT',
    locale: 'en-BD',
    budgetSensitivity: 'MEDIUM',
    longevityPreference: 'MEDIUM',
    repairabilityImportance: 'LOW',
    warrantyImportance: 'HIGH',
    localSellerPreference: 'HIGH',
    premiumPreference: 'NEUTRAL',
    preferredBrandIds: [],
    avoidedBrandIds: [],
    notifications: { email, webPush: false, inApp: true },
    createdAt: NOW,
    updatedAt: NOW,
  };
}

async function createActionHarness(mocks: {
  extractFollowUpAction?: AiService['extractFollowUpAction'];
  findProductById?: CatalogService['findProductById'];
  searchActiveProducts?: CatalogService['searchActiveProducts'];
  findVariantById?: CatalogService['findVariantById'];
  findVariantPriceSummary?: PricesService['findVariantPriceSummary'];
  getProductListings?: ListingsService['getProductListings'];
  getPreferences?: MeService['getPreferences'];
  upsertPreferences?: MeService['upsertPreferences'];
  saveProduct?: MeService['saveProduct'];
  createAlert?: AlertsService['createAlert'];
  findById?: ResearchSessionRepository['findById'];
  appendProductIds?: ResearchSessionRepository['appendProductIds'];
  listBySession?: ResearchMessageRepository['listBySession'];
  discoverAndCatalogProduct?: ResearchOrchestratorService['discoverAndCatalogProduct'];
  findByIdAndOwner?: ResearchMessageRepository['findByIdAndOwner'];
  findByActionIdempotencyKey?: ResearchMessageRepository['findByActionIdempotencyKey'];
  claimActionForExecution?: ResearchMessageRepository['claimActionForExecution'];
  markActionExecuted?: ResearchMessageRepository['markActionExecuted'];
  rollbackActionToConfirm?: ResearchMessageRepository['rollbackActionToConfirm'];
  markActionCancelled?: ResearchMessageRepository['markActionCancelled'];
}) {
  const mod = await Test.createTestingModule({
    providers: [
      ResearchActionService,
      {
        provide: AiService,
        useValue: {
          extractFollowUpAction:
            mocks.extractFollowUpAction ??
            vi.fn(async () => ({
              data: { actionType: 'NONE' as const },
              modelInfo: {
                provider: 'test',
                model: 'test',
                promptVersion: 'v1',
              },
            })),
        },
      },
      {
        provide: CatalogService,
        useValue: {
          findProductById:
            mocks.findProductById ?? vi.fn(async () => makeProduct()),
          searchActiveProducts:
            mocks.searchActiveProducts ?? vi.fn(async () => [makeProduct()]),
          findVariantById:
            mocks.findVariantById ?? vi.fn(async () => makeVariant()),
          claimProductRefreshLease: vi.fn(async () => ({
            acquired: true,
            product: makeProduct(),
          })),
        },
      },
      {
        provide: PricesService,
        useValue: {
          findVariantPriceSummary:
            mocks.findVariantPriceSummary ?? vi.fn(async () => null),
        },
      },
      {
        provide: MeService,
        useValue: {
          getPreferences:
            mocks.getPreferences ?? vi.fn(async () => makePreference(false)),
          upsertPreferences:
            mocks.upsertPreferences ?? vi.fn(async () => makePreference(true)),
          saveProduct: mocks.saveProduct ?? vi.fn(async () => ({})),
        },
      },
      {
        provide: AlertsService,
        useValue: {
          createAlert: mocks.createAlert ?? vi.fn(async () => ({})),
        },
      },
      {
        provide: ResearchSessionRepository,
        useValue: {
          findById: mocks.findById ?? vi.fn(async () => makeSession()),
          appendProductIds:
            mocks.appendProductIds ?? vi.fn(async () => undefined),
        },
      },
      {
        provide: ResearchMessageRepository,
        useValue: {
          listBySession:
            mocks.listBySession ??
            vi.fn(async () => ({ items: [], nextCursor: null })),
          findByIdAndOwner: mocks.findByIdAndOwner ?? vi.fn(async () => null),
          findByActionIdempotencyKey:
            mocks.findByActionIdempotencyKey ?? vi.fn(async () => null),
          claimActionForExecution:
            mocks.claimActionForExecution ?? vi.fn(async () => null),
          markActionExecuted:
            mocks.markActionExecuted ?? vi.fn(async () => null),
          rollbackActionToConfirm:
            mocks.rollbackActionToConfirm ?? vi.fn(async () => undefined),
          markActionCancelled:
            mocks.markActionCancelled ?? vi.fn(async () => null),
        },
      },
      {
        provide: IngestUrlUseCase,
        useValue: { ingestUrl: vi.fn() },
      },
      {
        provide: ResearchOrchestratorService,
        useValue: {
          discoverAndCatalogProduct:
            mocks.discoverAndCatalogProduct ?? vi.fn(async () => []),
        },
      },
      {
        provide: ListingsService,
        useValue: {
          getProductListings:
            mocks.getProductListings ??
            vi.fn(async () => ({ productId: PRODUCT_ID, items: [] })),
        },
      },
    ],
  }).compile();

  return mod.get(ResearchActionService);
}

describe('ResearchActionService', () => {
  it('emits NEEDS_INPUT when email channel is disabled in preferences and baseline price is missing for PERCENT_DROP', async () => {
    const service = await createActionHarness({
      extractFollowUpAction: vi.fn(async () => ({
        data: {
          actionType: 'CREATE_PRICE_ALERT' as const,
          productQuery: 'Galaxy A55',
          alertType: 'PERCENT_DROP' as const,
          percentDrop: 10,
          channels: ['EMAIL' as const],
        },
        modelInfo: { provider: 'test', model: 'test', promptVersion: 'v1' },
      })),
      getPreferences: vi.fn(async () => makePreference(false)),
      findVariantPriceSummary: vi.fn(async () => null),
    });

    const proposal = await service.planFollowUpAction({
      authSession: makeAuthSession(false),
      session: makeSession(),
      userMessage: 'Email me if Galaxy A55 drops 10%',
    });

    expect(proposal?.status).toBe('NEEDS_INPUT');
    expect(proposal?.missingFields).toContain('targetPriceMinor');
    expect(proposal?.missingFields).toContain('preference.notifications.email');
    expect(proposal?.preferencePatch).toEqual({
      notifications: { email: true },
    });
  });

  it('asks a SINGLE_SELECT clarification when product target is ambiguous', async () => {
    const p2 = makeProduct({
      id: '65f1a2b3c4d5e6f7a8b9c031',
      name: 'OnePlus Nord CE 5',
      slug: 'oneplus-nord-ce-5',
      defaultVariantId: '65f1a2b3c4d5e6f7a8b9c041',
    });
    const service = await createActionHarness({
      extractFollowUpAction: vi.fn(async () => ({
        data: { actionType: 'SAVE_PRODUCT' as const },
        modelInfo: { provider: 'test', model: 'test', promptVersion: 'v1' },
      })),
      findProductById: vi
        .fn()
        .mockResolvedValueOnce(makeProduct())
        .mockResolvedValueOnce(p2),
    });

    const proposal = await service.planFollowUpAction({
      authSession: makeAuthSession(false),
      session: {
        ...makeSession(),
        productIds: [PRODUCT_ID, p2.id],
      },
      userMessage: 'Save this to my watchlist',
    });

    expect(proposal?.status).toBe('NEEDS_INPUT');
    expect(proposal?.clarifications[0]?.key).toBe('target_product');
    expect(proposal?.clarifications[0]?.options).toEqual([
      'Samsung Galaxy A55',
      'OnePlus Nord CE 5',
    ]);
  });

  it('saves preferencePatch first and then executes createAlert on confirmAction', async () => {
    const callOrder: string[] = [];
    const proposal: ActionProposalDto = {
      actionId: 'act-1',
      status: 'READY_TO_CONFIRM',
      action: {
        type: 'CREATE_PRICE_ALERT',
        productId: PRODUCT_ID,
        variantId: VARIANT_ID,
        productName: 'Samsung Galaxy A55',
        productSlug: 'samsung-galaxy-a55',
        alertType: 'TARGET_PRICE',
        targetPriceMinor: 3800000,
        currency: 'BDT',
        country: 'BD',
        channels: ['IN_APP', 'EMAIL'],
        sellerIds: [],
        sellerNames: [],
      },
      missingFields: [],
      clarifications: [],
      preferencePatch: { notifications: { email: true, inApp: true } },
      requiresAccount: true,
      summary: 'Create price alert for Samsung Galaxy A55',
    };
    const pendingMsg: ResearchMessageDto = {
      id: MESSAGE_ID,
      sessionId: SESSION_ID,
      userId: USER_ID,
      role: 'ASSISTANT',
      content: 'Confirm below',
      evidenceIds: [],
      actionProposal: proposal,
      createdAt: NOW,
    };
    const executedMsg: ResearchMessageDto = {
      ...pendingMsg,
      actionProposal: {
        ...proposal,
        status: 'EXECUTED',
        resultUrl: '/p/samsung-galaxy-a55',
        executedAt: NOW,
      },
    };

    const upsertPreferences = vi.fn<MeService['upsertPreferences']>(
      async () => {
        callOrder.push('upsertPreferences');
        return makePreference(true);
      },
    );
    const createAlert = vi.fn<AlertsService['createAlert']>(async () => {
      callOrder.push('createAlert');
      return {
        id: '65f1a2b3c4d5e6f7a8b9c099',
        userId: USER_ID,
        productId: PRODUCT_ID,
        variantId: VARIANT_ID,
        country: 'BD',
        currency: 'BDT',
        type: 'TARGET_PRICE',
        basis: 'ITEM_PRICE',
        targetPriceMinor: 3800000,
        sellerIds: [],
        conditions: ['NEW'],
        mode: 'ONCE',
        cooldownHours: 24,
        channels: ['IN_APP', 'EMAIL'],
        ruleKey: 'rk-1',
        status: 'ACTIVE',
        triggerCount: 0,
        createdAt: NOW,
        updatedAt: NOW,
      };
    });

    const service = await createActionHarness({
      findByIdAndOwner: vi.fn(async () => pendingMsg),
      claimActionForExecution: vi.fn(async () => ({
        ...pendingMsg,
        actionProposal: { ...proposal, status: 'EXECUTING' as const },
      })),
      markActionExecuted: vi.fn(async () => executedMsg),
      upsertPreferences,
      createAlert,
    });

    const res = await service.confirmAction({
      authSession: makeAuthSession(false),
      sessionId: SESSION_ID,
      dto: { messageId: MESSAGE_ID, actionId: 'act-1' },
      idempotencyKey: 'idem-1',
    });

    expect(callOrder).toEqual(['upsertPreferences', 'createAlert']);
    expect(res.resultUrl).toBe('/p/samsung-galaxy-a55');
    expect(res.message.actionProposal?.status).toBe('EXECUTED');
  });

  it('rejects anonymous guests with 403 on account-only actions', async () => {
    const proposal: ActionProposalDto = {
      actionId: 'act-guest',
      status: 'READY_TO_CONFIRM',
      action: {
        type: 'SAVE_PRODUCT',
        productId: PRODUCT_ID,
        variantId: VARIANT_ID,
        productName: 'Samsung Galaxy A55',
        country: 'BD',
      },
      missingFields: [],
      clarifications: [],
      requiresAccount: true,
      summary: 'Save product',
    };
    const service = await createActionHarness({
      findById: vi.fn(async () => makeSession('guest-1')),
      findByIdAndOwner: vi.fn(async () => ({
        id: MESSAGE_ID,
        sessionId: SESSION_ID,
        userId: 'guest-1',
        role: 'ASSISTANT' as const,
        content: 'Confirm',
        evidenceIds: [],
        actionProposal: proposal,
        createdAt: NOW,
      })),
    });

    await expect(
      service.confirmAction({
        authSession: makeAuthSession(true),
        sessionId: SESSION_ID,
        dto: { messageId: MESSAGE_ID, actionId: 'act-guest' },
        idempotencyKey: 'idem-guest',
      }),
    ).rejects.toBeInstanceOf(ResearchAccountRequiredError);
  });

  it('throws 409 Conflict when atomic claim fails on concurrent/duplicate confirm', async () => {
    const proposal: ActionProposalDto = {
      actionId: 'act-dup',
      status: 'READY_TO_CONFIRM',
      action: {
        type: 'REFRESH_PRODUCT',
        productId: PRODUCT_ID,
        productName: 'Samsung Galaxy A55',
      },
      missingFields: [],
      clarifications: [],
      requiresAccount: false,
      summary: 'Refresh product',
    };
    const service = await createActionHarness({
      findByIdAndOwner: vi.fn(async () => ({
        id: MESSAGE_ID,
        sessionId: SESSION_ID,
        userId: USER_ID,
        role: 'ASSISTANT' as const,
        content: 'Confirm',
        evidenceIds: [],
        actionProposal: proposal,
        createdAt: NOW,
      })),
      claimActionForExecution: vi.fn(async () => null),
    });

    await expect(
      service.confirmAction({
        authSession: makeAuthSession(false),
        sessionId: SESSION_ID,
        dto: { messageId: MESSAGE_ID, actionId: 'act-dup' },
        idempotencyKey: 'idem-2',
      }),
    ).rejects.toBeInstanceOf(ResearchStateConflictError);
  });

  it('replays executed response for matching Idempotency-Key within 24h and supports cancelAction', async () => {
    const executedMsg: ResearchMessageDto = {
      id: MESSAGE_ID,
      sessionId: SESSION_ID,
      userId: USER_ID,
      role: 'ASSISTANT',
      content: 'Done',
      evidenceIds: [],
      actionProposal: {
        actionId: 'act-replay',
        status: 'EXECUTED',
        action: {
          type: 'REFRESH_PRODUCT',
          productId: PRODUCT_ID,
          productName: 'Samsung Galaxy A55',
        },
        missingFields: [],
        clarifications: [],
        requiresAccount: false,
        summary: 'Refresh',
        resultUrl: '/p/samsung-galaxy-a55',
        executedAt: NOW,
      },
      createdAt: NOW,
    };

    const cancelledMsg: ResearchMessageDto = {
      ...executedMsg,
      actionProposal: {
        ...executedMsg.actionProposal!,
        status: 'CANCELLED',
      },
    };

    const claimSpy = vi.fn();
    const service = await createActionHarness({
      findByActionIdempotencyKey: vi.fn(async () => executedMsg),
      claimActionForExecution: claimSpy,
      markActionCancelled: vi.fn(async () => cancelledMsg),
    });

    const replayed = await service.confirmAction({
      authSession: makeAuthSession(false),
      sessionId: SESSION_ID,
      dto: { messageId: MESSAGE_ID, actionId: 'act-replay' },
      idempotencyKey: 'idem-replay',
    });
    expect(claimSpy).not.toHaveBeenCalled();
    expect(replayed.resultUrl).toBe('/p/samsung-galaxy-a55');

    const cancelled = await service.cancelAction({
      authSession: makeAuthSession(false),
      sessionId: SESSION_ID,
      dto: { messageId: MESSAGE_ID, actionId: 'act-replay' },
    });
    expect(cancelled.actionProposal?.status).toBe('CANCELLED');
  });

  it('resolves product from intent.productNames when session.productIds is empty and offers compared product names as options when uncataloged', async () => {
    const service = await createActionHarness({
      extractFollowUpAction: vi.fn(async () => ({
        data: { actionType: 'CREATE_PRICE_ALERT' as const },
        modelInfo: { provider: 'test', model: 'test', promptVersion: 'v1' },
      })),
      searchActiveProducts: vi.fn(async () => []),
    });

    const multiSession: ResearchSessionDto = {
      ...makeSession(),
      productIds: [],
      intent: {
        ...makeSession().intent,
        productNames: ['Nothing Phone (2a)', 'Samsung Galaxy A55'],
      },
    };

    const proposal = await service.planFollowUpAction({
      authSession: makeAuthSession(false),
      session: multiSession,
      userMessage: 'add discount price alert for this product',
    });

    expect(proposal?.status).toBe('NEEDS_INPUT');
    expect(proposal?.clarifications[0]?.options).toEqual([
      'Nothing Phone (2a)',
      'Samsung Galaxy A55',
    ]);
  });

  it('auto-discovers and catalogs an uncataloged single intent product and continues NEEDS_INPUT reply deterministically', async () => {
    const appendProductIds = vi.fn(async () => undefined);
    const nothingProduct = makeProduct({
      id: PRODUCT_ID,
      name: 'Nothing Phone (2a)',
      slug: 'nothing-phone-2a',
      defaultVariantId: VARIANT_ID,
    });
    const service = await createActionHarness({
      extractFollowUpAction: vi
        .fn()
        .mockResolvedValueOnce({
          data: { actionType: 'CREATE_PRICE_ALERT' as const },
          modelInfo: { provider: 'test', model: 'test', promptVersion: 'v1' },
        })
        .mockResolvedValueOnce({
          data: { actionType: 'NONE' as const },
          modelInfo: { provider: 'test', model: 'test', promptVersion: 'v1' },
        }),
      searchActiveProducts: vi.fn(async () => []),
      discoverAndCatalogProduct: vi.fn(async () => [PRODUCT_ID]),
      findProductById: vi.fn(async () => nothingProduct),
      getPreferences: vi.fn(async () => makePreference(true)),
      appendProductIds,
      listBySession: vi
        .fn()
        .mockResolvedValueOnce({ items: [], nextCursor: null })
        .mockResolvedValueOnce({
          items: [
            {
              id: MESSAGE_ID,
              sessionId: SESSION_ID,
              userId: USER_ID,
              role: 'ASSISTANT',
              content: 'Target price?',
              evidenceIds: [],
              actionProposal: {
                actionId: 'act-pending',
                status: 'NEEDS_INPUT',
                action: {
                  type: 'CREATE_PRICE_ALERT',
                  productId: PRODUCT_ID,
                  variantId: VARIANT_ID,
                  productName: 'Nothing Phone (2a)',
                  productSlug: 'nothing-phone-2a',
                  alertType: 'TARGET_PRICE',
                  currency: 'BDT',
                  country: 'BD',
                  channels: ['IN_APP', 'EMAIL'],
                },
                missingFields: ['targetPriceMinor'],
                clarifications: [
                  {
                    key: 'target_price',
                    question: 'What target price?',
                    options: [],
                  },
                ],
                requiresAccount: true,
                summary: 'Create price alert for Nothing Phone (2a)',
              },
              createdAt: NOW,
            },
          ],
          nextCursor: null,
        }),
    });

    const uncatalogedSession: ResearchSessionDto = {
      ...makeSession(),
      productIds: [],
      intent: {
        ...makeSession().intent,
        productNames: ['Nothing Phone (2a)'],
      },
    };

    const firstTurn = await service.planFollowUpAction({
      authSession: makeAuthSession(false),
      session: uncatalogedSession,
      userMessage: 'add discount price alert for this product',
    });

    expect(appendProductIds).toHaveBeenCalledWith(SESSION_ID, [PRODUCT_ID]);
    expect(firstTurn?.status).toBe('NEEDS_INPUT');
    expect(firstTurn?.action.type).toBe('CREATE_PRICE_ALERT');
    expect(firstTurn?.clarifications[0]?.key).toBe('target_price');

    const secondTurn = await service.planFollowUpAction({
      authSession: makeAuthSession(false),
      session: { ...uncatalogedSession, productIds: [PRODUCT_ID] },
      userMessage: 'target_price: 35000',
    });

    expect(secondTurn?.status).toBe('READY_TO_CONFIRM');
    if (secondTurn?.action.type === 'CREATE_PRICE_ALERT') {
      expect(secondTurn.action.targetPriceMinor).toBe(3500000);
      expect(secondTurn.action.productId).toBe(PRODUCT_ID);
    }
  });

  it('transitions to READY_TO_CONFIRM without re-asking when user enables notification channels in NEEDS_INPUT reply', async () => {
    const service = await createActionHarness({
      extractFollowUpAction: vi.fn(async () => ({
        data: { actionType: 'NONE' as const },
        modelInfo: { provider: 'test', model: 'test', promptVersion: 'v1' },
      })),
      getPreferences: vi.fn(async () => makePreference(false)),
      listBySession: vi.fn(async () => ({
        items: [
          {
            id: MESSAGE_ID,
            sessionId: SESSION_ID,
            userId: USER_ID,
            role: 'ASSISTANT' as const,
            content: 'Details needed',
            evidenceIds: [],
            actionProposal: {
              actionId: 'act-pref-loop',
              status: 'NEEDS_INPUT' as const,
              action: {
                type: 'CREATE_PRICE_ALERT' as const,
                productId: PRODUCT_ID,
                variantId: VARIANT_ID,
                productName: 'Nothing Phone (2a)',
                productSlug: 'nothing-phone-2a',
                alertType: 'TARGET_PRICE' as const,
                currency: 'BDT',
                country: 'BD',
                channels: ['IN_APP' as const, 'EMAIL' as const],
                sellerIds: [],
                sellerNames: [],
              },
              missingFields: [
                'targetPriceMinor',
                'preference.notifications.email',
              ],
              clarifications: [
                { key: 'target_price', question: 'Target price?', options: [] },
                {
                  key: 'enable_notification_channels',
                  question: 'Enable Email?',
                  options: [
                    'Yes, enable Email & In-app inbox',
                    'Use In-app only',
                  ],
                },
              ],
              preferencePatch: { notifications: { email: true } },
              requiresAccount: true,
              summary: 'Create price alert for Nothing Phone (2a)',
            },
            createdAt: NOW,
          },
        ],
        nextCursor: null,
      })),
    });

    const result = await service.planFollowUpAction({
      authSession: makeAuthSession(false),
      session: makeSession(),
      userMessage:
        'Target price: 25000 · Notifications: Yes, enable Email & In-app inbox',
    });

    expect(result?.status).toBe('READY_TO_CONFIRM');
    expect(result?.clarifications).toEqual([]);
    expect(result?.preferencePatch?.notifications).toEqual({
      email: true,
      inApp: true,
    });
    if (result?.action.type === 'CREATE_PRICE_ALERT') {
      expect(result.action.targetPriceMinor).toBe(2500000);
    }
  });

  it('asks for specific online platform or any verified store and forwards selected sellerIds to createAlert', async () => {
    const sellerId1 = '65f1a2b3c4d5e6f7a8b9c111';
    const sellerId2 = '65f1a2b3c4d5e6f7a8b9c222';
    const makeListing = (
      id: string,
      sellerId: string,
      sourceId: string,
      canonicalUrl: string,
    ): PublicListingItemDto => ({
      id,
      listingKey: `key-${id}`,
      sourceId,
      sellerId,
      url: canonicalUrl,
      canonicalUrl,
      isAffiliate: false,
      title: 'Nothing Phone (2a) 5G',
      productId: PRODUCT_ID,
      variantId: VARIANT_ID,
      match: {
        result: 'SAME_PRODUCT',
        state: 'CONFIRMED',
        method: 'TITLE_SIMILARITY',
        confidence: 0.95,
        reasons: ['exact match'],
      },
      condition: 'NEW',
      country: 'BD',
      currency: 'BDT',
      current: {
        priceMinor: 2849900,
        availability: 'IN_STOCK',
        lastChangedAt: NOW,
      },
      flags: [],
      status: 'ACTIVE',
      firstSeenAt: NOW,
      lastCheckedAt: NOW,
      lastSeenAt: NOW,
      nextCheckAt: NOW,
      failCount: 0,
      createdAt: NOW,
      updatedAt: NOW,
      outPath: `/out/${id}`,
    });

    const getProductListings = vi.fn(async () => ({
      productId: PRODUCT_ID,
      items: [
        makeListing(
          '65f1a2b3c4d5e6f7a8b9c301',
          sellerId1,
          '65f1a2b3c4d5e6f7a8b9c401',
          'https://www.startech.com.bd/nothing-phone-2a',
        ),
        makeListing(
          '65f1a2b3c4d5e6f7a8b9c302',
          sellerId2,
          '65f1a2b3c4d5e6f7a8b9c402',
          'https://www.ryans.com/nothing-phone-2a',
        ),
      ],
    }));

    const firstService = await createActionHarness({
      extractFollowUpAction: vi.fn(async () => ({
        data: {
          actionType: 'CREATE_PRICE_ALERT' as const,
          productQuery: 'Samsung Galaxy A55',
          alertType: 'TARGET_PRICE' as const,
          targetPriceMinor: 2500000,
          channels: ['IN_APP' as const, 'EMAIL' as const],
        },
        modelInfo: { provider: 'test', model: 'test', promptVersion: 'v1' },
      })),
      getPreferences: vi.fn(async () => makePreference(true)),
      getProductListings,
    });

    const firstProposal = await firstService.planFollowUpAction({
      authSession: makeAuthSession(false),
      session: makeSession(),
      userMessage: 'Alert me when price drops below 25000',
    });

    expect(firstProposal?.status).toBe('NEEDS_INPUT');
    expect(firstProposal?.missingFields).toContain('sellerScope');
    expect(firstProposal?.clarifications[0]?.key).toBe('seller_scope');
    expect(firstProposal?.clarifications[0]?.options).toEqual([
      'Any verified store',
      'startech.com.bd',
      'ryans.com',
    ]);

    const createAlert = vi.fn<AlertsService['createAlert']>(async () => ({
      id: '65f1a2b3c4d5e6f7a8b9c099',
      userId: USER_ID,
      productId: PRODUCT_ID,
      variantId: VARIANT_ID,
      country: 'BD',
      currency: 'BDT',
      type: 'TARGET_PRICE',
      basis: 'ITEM_PRICE',
      targetPriceMinor: 2500000,
      sellerIds: [sellerId1],
      conditions: ['NEW'],
      mode: 'ONCE',
      cooldownHours: 24,
      channels: ['IN_APP', 'EMAIL'],
      ruleKey: 'rk-seller-1',
      status: 'ACTIVE',
      triggerCount: 0,
      createdAt: NOW,
      updatedAt: NOW,
    }));
    const readyProposal: ActionProposalDto = {
      actionId: 'act-seller-1',
      status: 'READY_TO_CONFIRM',
      action: {
        type: 'CREATE_PRICE_ALERT',
        productId: PRODUCT_ID,
        variantId: VARIANT_ID,
        productName: 'Samsung Galaxy A55',
        productSlug: 'samsung-galaxy-a55',
        alertType: 'TARGET_PRICE',
        targetPriceMinor: 2500000,
        currency: 'BDT',
        country: 'BD',
        channels: ['IN_APP', 'EMAIL'],
        sellerIds: [sellerId1],
        sellerNames: ['startech.com.bd'],
      },
      missingFields: [],
      clarifications: [],
      requiresAccount: true,
      summary: 'Create price alert',
    };
    const claimActionForExecution = vi.fn(async () => ({
      id: MESSAGE_ID,
      sessionId: SESSION_ID,
      userId: USER_ID,
      role: 'ASSISTANT' as const,
      content: 'Ready',
      evidenceIds: [],
      actionProposal: {
        ...readyProposal,
        status: 'EXECUTING' as const,
      },
      createdAt: NOW,
    }));

    const secondService = await createActionHarness({
      extractFollowUpAction: vi.fn(async () => ({
        data: { actionType: 'NONE' as const },
        modelInfo: { provider: 'test', model: 'test', promptVersion: 'v1' },
      })),
      getPreferences: vi.fn(async () => makePreference(true)),
      getProductListings,
      findByIdAndOwner: vi.fn(async () => ({
        id: MESSAGE_ID,
        sessionId: SESSION_ID,
        userId: USER_ID,
        role: 'ASSISTANT' as const,
        content: 'Ready',
        evidenceIds: [],
        actionProposal: readyProposal,
        createdAt: NOW,
      })),
      listBySession: vi.fn(async () => ({
        items: [
          {
            id: MESSAGE_ID,
            sessionId: SESSION_ID,
            userId: USER_ID,
            role: 'ASSISTANT' as const,
            content: 'Select store',
            evidenceIds: [],
            actionProposal: firstProposal,
            createdAt: NOW,
          },
        ],
        nextCursor: null,
      })),
      claimActionForExecution,
      createAlert,
      markActionExecuted: vi.fn(async () => ({
        id: MESSAGE_ID,
        sessionId: SESSION_ID,
        userId: USER_ID,
        role: 'ASSISTANT' as const,
        content: 'Executed',
        evidenceIds: [],
        createdAt: NOW,
      })),
    });

    const secondProposal = await secondService.planFollowUpAction({
      authSession: makeAuthSession(false),
      session: makeSession(),
      userMessage: 'seller_scope: startech.com.bd',
    });

    expect(secondProposal?.status).toBe('READY_TO_CONFIRM');
    if (secondProposal?.action.type === 'CREATE_PRICE_ALERT') {
      expect(secondProposal.action.sellerIds).toEqual([sellerId1]);
      expect(secondProposal.action.sellerNames).toEqual(['startech.com.bd']);
    }

    await secondService.confirmAction({
      authSession: makeAuthSession(false),
      sessionId: SESSION_ID,
      dto: {
        messageId: MESSAGE_ID,
        actionId: 'act-seller-1',
      },
      idempotencyKey: 'idem-seller-1',
    });

    expect(createAlert).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        sellerIds: [sellerId1],
      }),
      'idem-seller-1',
    );
  });
});
