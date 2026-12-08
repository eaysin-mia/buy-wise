import { randomUUID } from 'node:crypto';
import { Injectable, Optional } from '@nestjs/common';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import type { UserPreferenceDto } from '@buywise/dtos/me';
import type {
  ActionPreferencePatchDto,
  ActionProposalDto,
  CancelResearchActionDto,
  ConfirmResearchActionDto,
  ConfirmResearchActionResponseDto,
  ProposedActionDto,
  ResearchMessageDto,
  ResearchSessionDto,
} from '@buywise/dtos/research';
import { AlertsService } from '#modules/alerts/application/alerts.service.js';
import { AiService } from '#modules/ai/application/ai.service.js';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { IngestUrlUseCase } from '#modules/matching/application/ingest-url.use-case.js';
import { ListingsService } from '#modules/listings/application/listings.service.js';
import { MeService } from '#modules/me/application/me.service.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import {
  buildAmbiguousProductClarification,
  doesActionRequireAccount,
  evaluateAlertActionSlots,
  hasNonEmptyPreferencePatch,
  mergePreferenceWithPatch,
  parsePendingActionReply,
} from '../domain/research-action.rules.js';
import {
  ResearchAccountRequiredError,
  ResearchOwnershipError,
  ResearchSessionNotFoundError,
  ResearchStateConflictError,
  ResearchUnauthorizedError,
  ResearchValidationError,
} from '../domain/research.errors.js';
import { ResearchMessageRepository } from '../repositories/research-message/research-message.repository.js';
import { ResearchSessionRepository } from '../repositories/research-session/research-session.repository.js';
import { ResearchOrchestratorService } from './research-orchestrator.service.js';

interface ResolvedProductCandidate {
  readonly productId: string;
  readonly variantId: string;
  readonly name: string;
  readonly slug: string;
}

@Injectable()
export class ResearchActionService {
  constructor(
    private readonly ai: AiService,
    private readonly catalog: CatalogService,
    private readonly prices: PricesService,
    private readonly meService: MeService,
    private readonly alertsService: AlertsService,
    private readonly sessions: ResearchSessionRepository,
    private readonly messages: ResearchMessageRepository,
    @Optional() private readonly ingestUrlUseCase?: IngestUrlUseCase,
    @Optional() private readonly orchestrator?: ResearchOrchestratorService,
    @Optional() private readonly listingsService?: ListingsService,
  ) {}

  async planFollowUpAction(input: {
    authSession: AuthSessionDto | null;
    session: ResearchSessionDto;
    userMessage: string;
  }): Promise<ActionProposalDto | undefined> {
    const defaultCountry = input.session.intent.country || 'BD';
    const defaultCurrency =
      input.session.intent.budget?.currency ??
      (defaultCountry === 'BD' ? 'BDT' : 'USD');

    const sessionProducts = await this.loadSessionProducts(
      input.session.productIds,
      input.session.intent.productNames,
    );
    const pendingProposal = await this.findLatestPendingProposal(
      input.session.id,
    );

    const { data: llmExtracted } = await this.ai.extractFollowUpAction({
      userMessage: input.userMessage,
      sessionTitle: input.session.rawInput,
      intentProductNames: input.session.intent.productNames,
      sessionProducts,
      ...(pendingProposal
        ? {
            pendingAction: {
              type: pendingProposal.action.type,
              ...('productName' in pendingProposal.action
                ? { productName: pendingProposal.action.productName }
                : {}),
              missingFields: pendingProposal.missingFields,
            },
          }
        : {}),
      defaultCountry,
      defaultCurrency,
    });

    const pendingParsed = pendingProposal
      ? parsePendingActionReply(input.userMessage, pendingProposal)
      : undefined;

    const extracted = this.mergeWithPendingProposal(
      llmExtracted,
      pendingProposal,
      pendingParsed,
    );

    if (extracted.actionType === 'NONE') {
      return undefined;
    }

    const preference = await this.loadAccountPreferenceIfEligible(
      input.authSession,
    );
    const actionId = randomUUID();

    switch (extracted.actionType) {
      case 'SET_USER_PREFERENCE':
        return this.planPreferenceAction(actionId, extracted.preferencePatch);

      case 'CREATE_PRICE_ALERT':
        return this.planAlertAction({
          actionId,
          sessionId: input.session.id,
          extracted,
          sessionProducts,
          intentProductNames: input.session.intent.productNames,
          preference,
          defaultCountry,
          defaultCurrency,
        });

      case 'SAVE_PRODUCT':
        return this.planSaveProductAction({
          actionId,
          sessionId: input.session.id,
          productQuery: extracted.productQuery,
          productUrl: extracted.url,
          notes: extracted.notes,
          sessionProducts,
          intentProductNames: input.session.intent.productNames,
          defaultCountry: extracted.country ?? defaultCountry,
          defaultCurrency,
        });

      case 'INGEST_PRODUCT_URL':
        return this.planIngestUrlAction({
          actionId,
          url: extracted.url,
          country: extracted.country ?? defaultCountry,
          currency: extracted.currency ?? defaultCurrency,
        });

      case 'REFRESH_PRODUCT':
        return this.planRefreshProductAction({
          actionId,
          sessionId: input.session.id,
          productQuery: extracted.productQuery,
          productUrl: extracted.url,
          sessionProducts,
          intentProductNames: input.session.intent.productNames,
          defaultCountry,
          defaultCurrency,
        });

      case 'COMPARE_VARIANTS':
        return this.planCompareAction({
          actionId,
          productNames: extracted.productNames,
          sessionProducts,
        });
    }
  }

  async confirmAction(input: {
    authSession: AuthSessionDto | null;
    sessionId: string;
    dto: ConfirmResearchActionDto;
    idempotencyKey: string;
  }): Promise<ConfirmResearchActionResponseDto> {
    const key =
      typeof input.idempotencyKey === 'string'
        ? input.idempotencyKey.trim()
        : '';
    if (!key) {
      throw new ResearchValidationError('Idempotency-Key header is required');
    }

    const actor = this.requireActor(input.authSession);
    const owned = await this.sessions.findById(input.sessionId);
    if (!owned) {
      throw new ResearchSessionNotFoundError(input.sessionId);
    }
    if (owned.userId !== actor.userId) {
      throw new ResearchOwnershipError();
    }

    const replayed = await this.messages.findByActionIdempotencyKey(
      actor.userId,
      input.sessionId,
      key,
    );
    if (replayed?.actionProposal) {
      return {
        message: replayed,
        ...(replayed.actionProposal.resultUrl
          ? { resultUrl: replayed.actionProposal.resultUrl }
          : {}),
      };
    }

    const existingMessage = await this.messages.findByIdAndOwner(
      input.dto.messageId,
      input.sessionId,
      actor.userId,
    );
    const proposal = existingMessage?.actionProposal;
    if (
      !existingMessage ||
      !proposal ||
      proposal.actionId !== input.dto.actionId
    ) {
      throw new ResearchStateConflictError('Pending action proposal not found');
    }

    if (doesActionRequireAccount(proposal.action.type) && actor.isAnonymous) {
      throw new ResearchAccountRequiredError();
    }

    const claimed = await this.messages.claimActionForExecution(
      input.dto.messageId,
      input.sessionId,
      actor.userId,
      input.dto.actionId,
    );
    if (!claimed?.actionProposal) {
      throw new ResearchStateConflictError(
        'Action proposal is no longer in READY_TO_CONFIRM state',
      );
    }

    try {
      const mergedPreferencePatch =
        input.dto.preferencePatch ?? proposal.preferencePatch;
      if (hasNonEmptyPreferencePatch(mergedPreferencePatch)) {
        await this.meService.upsertPreferences(
          input.authSession,
          this.toUpsertPreferenceInput(mergedPreferencePatch),
        );
      }

      const resultUrl = await this.executePrimaryAction({
        authSession: input.authSession,
        proposal: claimed.actionProposal,
        overrides: input.dto.actionOverrides,
        idempotencyKey: key,
      });

      const completedProposal: ActionProposalDto = {
        ...claimed.actionProposal,
        ...(mergedPreferencePatch
          ? { preferencePatch: mergedPreferencePatch }
          : {}),
        status: 'EXECUTED',
        resultUrl,
        executedAt: new Date().toISOString(),
      };

      const updated = await this.messages.markActionExecuted(
        input.dto.messageId,
        completedProposal,
        key,
      );
      if (!updated) {
        throw new ResearchStateConflictError('Failed to finalize action state');
      }

      return {
        message: updated,
        resultUrl,
      };
    } catch (error) {
      await this.messages.rollbackActionToConfirm(input.dto.messageId);
      throw error;
    }
  }

  async cancelAction(input: {
    authSession: AuthSessionDto | null;
    sessionId: string;
    dto: CancelResearchActionDto;
  }): Promise<ResearchMessageDto> {
    const actor = this.requireActor(input.authSession);
    const owned = await this.sessions.findById(input.sessionId);
    if (!owned) {
      throw new ResearchSessionNotFoundError(input.sessionId);
    }
    if (owned.userId !== actor.userId) {
      throw new ResearchOwnershipError();
    }

    const cancelled = await this.messages.markActionCancelled(
      input.dto.messageId,
      input.sessionId,
      actor.userId,
      input.dto.actionId,
    );
    if (!cancelled) {
      throw new ResearchStateConflictError(
        'Action proposal cannot be cancelled in its current state',
      );
    }
    return cancelled;
  }

  private async executePrimaryAction(input: {
    authSession: AuthSessionDto | null;
    proposal: ActionProposalDto;
    overrides?: ConfirmResearchActionDto['actionOverrides'];
    idempotencyKey: string;
  }): Promise<string> {
    const action = input.proposal.action;

    switch (action.type) {
      case 'SET_USER_PREFERENCE': {
        if (!hasNonEmptyPreferencePatch(action.preferencePatch)) {
          throw new ResearchValidationError('No preference updates provided');
        }
        await this.meService.upsertPreferences(
          input.authSession,
          this.toUpsertPreferenceInput(action.preferencePatch),
        );
        return '/settings/preferences';
      }

      case 'CREATE_PRICE_ALERT': {
        const variantId = input.overrides?.variantId ?? action.variantId;
        if (!variantId) {
          throw new ResearchValidationError(
            'A verified product variant is required for a price alert',
          );
        }
        const variant = await this.catalog.findVariantById(variantId);
        if (!variant || variant.status !== 'ACTIVE') {
          throw new ResearchValidationError(
            'Selected product variant is no longer active',
          );
        }

        const alertType = input.overrides?.alertType ?? action.alertType;
        const targetPriceMinor =
          input.overrides?.targetPriceMinor ?? action.targetPriceMinor;
        const percentDrop = input.overrides?.percentDrop ?? action.percentDrop;
        const channels = input.overrides?.channels ?? action.channels;
        const sellerIds = input.overrides?.sellerIds ?? action.sellerIds;

        await this.alertsService.createAlert(
          input.authSession,
          {
            variantId,
            country: action.country,
            currency: action.currency,
            type: alertType,
            basis: 'ITEM_PRICE',
            ...(targetPriceMinor !== undefined ? { targetPriceMinor } : {}),
            ...(percentDrop !== undefined ? { percentDrop } : {}),
            sellerIds,
            conditions: ['NEW'],
            mode: 'ONCE',
            cooldownHours: 24,
            channels,
          },
          input.idempotencyKey,
        );

        return action.productSlug ? `/p/${action.productSlug}` : '/watchlist';
      }

      case 'SAVE_PRODUCT': {
        const variantId = input.overrides?.variantId ?? action.variantId;
        if (!variantId) {
          throw new ResearchValidationError(
            'A verified product variant is required to save',
          );
        }
        const variant = await this.catalog.findVariantById(variantId);
        if (!variant || variant.status !== 'ACTIVE') {
          throw new ResearchValidationError(
            'Selected product variant is no longer active',
          );
        }

        await this.meService.saveProduct(
          input.authSession,
          {
            variantId,
            country: action.country,
            ...(action.notes ? { notes: action.notes } : {}),
            tracking: { enabled: true },
          },
          input.idempotencyKey,
        );
        return '/watchlist';
      }

      case 'INGEST_PRODUCT_URL': {
        if (!this.ingestUrlUseCase) {
          throw new ResearchStateConflictError(
            'URL ingestion service is unavailable',
          );
        }
        const ingested = await this.ingestUrlUseCase.ingestUrl({
          url: action.url,
          country: action.country,
          currency: action.currency,
        });
        if (ingested.decision?.productId) {
          const product = await this.catalog.findProductById(
            ingested.decision.productId,
          );
          if (product?.slug) {
            return `/p/${product.slug}`;
          }
        }
        return '/search';
      }

      case 'REFRESH_PRODUCT': {
        await this.catalog.claimProductRefreshLease(action.productId);
        return action.productSlug ? `/p/${action.productSlug}` : '/search';
      }

      case 'COMPARE_VARIANTS': {
        const verifiedIds: string[] = [];
        for (const variantId of action.variantIds.slice(0, 3)) {
          const variant = await this.catalog.findVariantById(variantId);
          if (variant && variant.status === 'ACTIVE') {
            verifiedIds.push(variant.id);
          }
        }
        if (verifiedIds.length < 2) {
          throw new ResearchValidationError(
            'At least two active variants are required for comparison',
          );
        }
        return `/compare?variantIds=${encodeURIComponent(verifiedIds.join(','))}`;
      }
    }
  }

  private planPreferenceAction(
    actionId: string,
    preferencePatch?: ActionPreferencePatchDto,
  ): ActionProposalDto {
    if (!hasNonEmptyPreferencePatch(preferencePatch)) {
      return {
        actionId,
        status: 'NEEDS_INPUT',
        action: {
          type: 'SET_USER_PREFERENCE',
          preferencePatch: {},
        },
        missingFields: ['preferencePatch'],
        clarifications: [
          {
            key: 'preference_channels',
            question:
              'Which notification channels would you like enabled in your preferences?',
            options: [
              'Enable Email & In-app notifications',
              'In-app notifications only',
              'Disable Email notifications',
            ],
          },
        ],
        requiresAccount: true,
        summary: 'Update your account shopping & notification preferences',
      };
    }

    return {
      actionId,
      status: 'READY_TO_CONFIRM',
      action: {
        type: 'SET_USER_PREFERENCE',
        preferencePatch: preferencePatch ?? {},
      },
      missingFields: [],
      clarifications: [],
      preferencePatch,
      requiresAccount: true,
      summary: 'Save updated shopping & notification preferences',
    };
  }

  private async planAlertAction(input: {
    actionId: string;
    sessionId: string;
    extracted: {
      productQuery?: string;
      url?: string;
      alertType?: 'TARGET_PRICE' | 'PERCENT_DROP' | 'BACK_IN_STOCK';
      targetPriceMinor?: number;
      percentDrop?: number;
      channels?: ('IN_APP' | 'EMAIL' | 'WEB_PUSH')[];
      country?: string;
      currency?: string;
      preferencePatch?: ActionPreferencePatchDto;
      sellerSelection?: string;
      prevSellerIds?: readonly string[];
      prevSellerNames?: readonly string[];
      sellerScopeAnswered?: boolean;
    };
    sessionProducts: ResolvedProductCandidate[];
    intentProductNames: readonly string[];
    preference: UserPreferenceDto | null;
    defaultCountry: string;
    defaultCurrency: string;
  }): Promise<ActionProposalDto> {
    const country = input.extracted.country ?? input.defaultCountry;
    const currency = input.extracted.currency ?? input.defaultCurrency;
    const resolved = await this.resolveSingleProductWithAutoCatalog({
      sessionId: input.sessionId,
      productQuery: input.extracted.productQuery,
      productUrl: input.extracted.url,
      sessionProducts: input.sessionProducts,
      intentProductNames: input.intentProductNames,
      country,
      currency,
    });
    const channels = input.extracted.channels ?? ['IN_APP', 'EMAIL'];
    const alertType = input.extracted.alertType ?? 'TARGET_PRICE';

    if (resolved.kind !== 'FOUND') {
      const placeholderName =
        input.extracted.productQuery ??
        input.intentProductNames[0] ??
        'Selected product';
      const placeholderAction: ProposedActionDto = {
        type: 'CREATE_PRICE_ALERT',
        productName: placeholderName,
        alertType,
        ...(input.extracted.targetPriceMinor
          ? { targetPriceMinor: input.extracted.targetPriceMinor }
          : {}),
        ...(input.extracted.percentDrop
          ? { percentDrop: input.extracted.percentDrop }
          : {}),
        country,
        currency,
        channels,
        sellerIds: [],
        sellerNames: [],
      };
      return {
        actionId: input.actionId,
        status: 'NEEDS_INPUT',
        action: placeholderAction,
        missingFields: ['productId'],
        clarifications: [
          resolved.kind === 'AMBIGUOUS'
            ? buildAmbiguousProductClarification(
                resolved.candidates.map((c) => ({
                  id: c.productId,
                  name: c.name,
                })),
              )
            : this.buildMissingProductClarification(
                input.intentProductNames,
                'set a price alert',
              ),
        ],
        requiresAccount: true,
        summary:
          input.intentProductNames.length === 1
            ? `Create price alert for ${input.intentProductNames[0]}`
            : 'Select a product to create a price alert',
      };
    }

    const [summary, availableSellers] = await Promise.all([
      this.prices.findVariantPriceSummary({
        variantId: resolved.candidate.variantId,
        country,
        currency,
        condition: 'NEW',
      }),
      this.loadAvailableSellers(
        resolved.candidate.productId,
        resolved.candidate.variantId,
        country,
      ),
    ]);

    let sellerIds = [...(input.extracted.prevSellerIds ?? [])];
    let sellerNames = [...(input.extracted.prevSellerNames ?? [])];
    let sellerScopeAnswered = Boolean(
      input.extracted.sellerScopeAnswered || sellerIds.length > 0,
    );

    if (input.extracted.sellerSelection === 'ANY') {
      sellerIds = [];
      sellerNames = [];
      sellerScopeAnswered = true;
    } else if (input.extracted.sellerSelection) {
      const normalizedQuery = input.extracted.sellerSelection.toLowerCase();
      const matched = availableSellers.find(
        (seller) =>
          seller.sellerName.toLowerCase() === normalizedQuery ||
          seller.sellerName.toLowerCase().includes(normalizedQuery) ||
          normalizedQuery.includes(seller.sellerName.toLowerCase()),
      );
      if (matched) {
        sellerIds = [matched.sellerId];
        sellerNames = [matched.sellerName];
        sellerScopeAnswered = true;
      }
    }

    const alertAction: Extract<
      ProposedActionDto,
      { type: 'CREATE_PRICE_ALERT' }
    > = {
      type: 'CREATE_PRICE_ALERT',
      productId: resolved.candidate.productId,
      variantId: resolved.candidate.variantId,
      productName: resolved.candidate.name,
      productSlug: resolved.candidate.slug,
      alertType,
      ...(input.extracted.targetPriceMinor
        ? { targetPriceMinor: input.extracted.targetPriceMinor }
        : {}),
      ...(input.extracted.percentDrop
        ? { percentDrop: input.extracted.percentDrop }
        : {}),
      country,
      currency,
      channels,
      sellerIds,
      sellerNames,
    };

    const effectivePreference = mergePreferenceWithPatch(
      input.preference,
      input.extracted.preferencePatch,
    );

    const evaluation = evaluateAlertActionSlots({
      action: alertAction,
      preference: effectivePreference,
      hasActivePriceBaseline: Boolean(summary?.currentLowest),
      availableSellers,
      sellerScopeAnswered,
    });

    const mergedPreferencePatch: ActionPreferencePatchDto | undefined =
      input.extracted.preferencePatch || evaluation.preferencePatch
        ? {
            ...input.extracted.preferencePatch,
            ...evaluation.preferencePatch,
            notifications: {
              ...input.extracted.preferencePatch?.notifications,
              ...evaluation.preferencePatch?.notifications,
            },
          }
        : undefined;

    return {
      actionId: input.actionId,
      status: evaluation.status,
      action: alertAction,
      missingFields: evaluation.missingFields,
      clarifications: evaluation.clarifications,
      ...(mergedPreferencePatch
        ? { preferencePatch: mergedPreferencePatch }
        : {}),
      requiresAccount: true,
      summary: `Create price alert for ${resolved.candidate.name}`,
    };
  }

  private async planSaveProductAction(input: {
    actionId: string;
    sessionId: string;
    productQuery?: string;
    productUrl?: string;
    notes?: string;
    sessionProducts: ResolvedProductCandidate[];
    intentProductNames: readonly string[];
    defaultCountry: string;
    defaultCurrency: string;
  }): Promise<ActionProposalDto> {
    const resolved = await this.resolveSingleProductWithAutoCatalog({
      sessionId: input.sessionId,
      productQuery: input.productQuery,
      productUrl: input.productUrl,
      sessionProducts: input.sessionProducts,
      intentProductNames: input.intentProductNames,
      country: input.defaultCountry,
      currency: input.defaultCurrency,
    });
    if (resolved.kind !== 'FOUND') {
      return {
        actionId: input.actionId,
        status: 'NEEDS_INPUT',
        action: {
          type: 'SAVE_PRODUCT',
          productName:
            input.productQuery ??
            input.intentProductNames[0] ??
            'Selected product',
          country: input.defaultCountry,
        },
        missingFields: ['productId'],
        clarifications: [
          resolved.kind === 'AMBIGUOUS'
            ? buildAmbiguousProductClarification(
                resolved.candidates.map((c) => ({
                  id: c.productId,
                  name: c.name,
                })),
              )
            : this.buildMissingProductClarification(
                input.intentProductNames,
                'save to your watchlist',
              ),
        ],
        requiresAccount: true,
        summary:
          input.intentProductNames.length === 1
            ? `Save ${input.intentProductNames[0]} to your watchlist`
            : 'Select a product to save to your watchlist',
      };
    }

    return {
      actionId: input.actionId,
      status: 'READY_TO_CONFIRM',
      action: {
        type: 'SAVE_PRODUCT',
        productId: resolved.candidate.productId,
        variantId: resolved.candidate.variantId,
        productName: resolved.candidate.name,
        productSlug: resolved.candidate.slug,
        country: input.defaultCountry,
        ...(input.notes ? { notes: input.notes } : {}),
      },
      missingFields: [],
      clarifications: [],
      requiresAccount: true,
      summary: `Save ${resolved.candidate.name} to your watchlist`,
    };
  }

  private planIngestUrlAction(input: {
    actionId: string;
    url?: string;
    country: string;
    currency: string;
  }): ActionProposalDto {
    if (!input.url) {
      return {
        actionId: input.actionId,
        status: 'NEEDS_INPUT',
        action: {
          type: 'INGEST_PRODUCT_URL',
          url: 'https://example.com',
          country: input.country,
          currency: input.currency,
        },
        missingFields: ['url'],
        clarifications: [
          {
            key: 'product_url',
            question:
              'Paste the retailer product URL you want BuyWise to fetch and catalog.',
            options: [],
          },
        ],
        requiresAccount: false,
        summary: 'Provide a retailer product URL to catalog',
      };
    }

    return {
      actionId: input.actionId,
      status: 'READY_TO_CONFIRM',
      action: {
        type: 'INGEST_PRODUCT_URL',
        url: input.url,
        country: input.country,
        currency: input.currency,
      },
      missingFields: [],
      clarifications: [],
      requiresAccount: false,
      summary: `Fetch and catalog product from ${input.url}`,
    };
  }

  private async planRefreshProductAction(input: {
    actionId: string;
    sessionId: string;
    productQuery?: string;
    productUrl?: string;
    sessionProducts: ResolvedProductCandidate[];
    intentProductNames: readonly string[];
    defaultCountry: string;
    defaultCurrency: string;
  }): Promise<ActionProposalDto> {
    const resolved = await this.resolveSingleProductWithAutoCatalog({
      sessionId: input.sessionId,
      productQuery: input.productQuery,
      productUrl: input.productUrl,
      sessionProducts: input.sessionProducts,
      intentProductNames: input.intentProductNames,
      country: input.defaultCountry,
      currency: input.defaultCurrency,
    });
    if (resolved.kind !== 'FOUND') {
      return {
        actionId: input.actionId,
        status: 'NEEDS_INPUT',
        action: {
          type: 'REFRESH_PRODUCT',
          productId:
            input.sessionProducts[0]?.productId ?? '000000000000000000000000',
          productName:
            input.productQuery ??
            input.intentProductNames[0] ??
            'Selected product',
        },
        missingFields: ['productId'],
        clarifications: [
          resolved.kind === 'AMBIGUOUS'
            ? buildAmbiguousProductClarification(
                resolved.candidates.map((c) => ({
                  id: c.productId,
                  name: c.name,
                })),
              )
            : this.buildMissingProductClarification(
                input.intentProductNames,
                'refresh live prices',
              ),
        ],
        requiresAccount: false,
        summary:
          input.intentProductNames.length === 1
            ? `Refresh live prices for ${input.intentProductNames[0]}`
            : 'Select a product to refresh live prices',
      };
    }

    return {
      actionId: input.actionId,
      status: 'READY_TO_CONFIRM',
      action: {
        type: 'REFRESH_PRODUCT',
        productId: resolved.candidate.productId,
        productName: resolved.candidate.name,
        productSlug: resolved.candidate.slug,
      },
      missingFields: [],
      clarifications: [],
      requiresAccount: false,
      summary: `Queue live price & stock refresh for ${resolved.candidate.name}`,
    };
  }

  private async planCompareAction(input: {
    actionId: string;
    productNames?: string[];
    sessionProducts: ResolvedProductCandidate[];
  }): Promise<ActionProposalDto> {
    const resolved: ResolvedProductCandidate[] = [];
    for (const name of (input.productNames ?? []).slice(0, 3)) {
      const match = await this.resolveSingleProduct(
        name,
        input.sessionProducts,
      );
      if (match.kind === 'FOUND') {
        if (!resolved.some((r) => r.variantId === match.candidate.variantId)) {
          resolved.push(match.candidate);
        }
      }
    }
    if (resolved.length < 2 && input.sessionProducts.length >= 2) {
      for (const sp of input.sessionProducts.slice(0, 3)) {
        if (!resolved.some((r) => r.variantId === sp.variantId)) {
          resolved.push(sp);
        }
      }
    }

    if (resolved.length < 2) {
      return {
        actionId: input.actionId,
        status: 'NEEDS_INPUT',
        action: {
          type: 'COMPARE_VARIANTS',
          variantIds: ['000000000000000000000001', '000000000000000000000002'],
          productNames: ['Product A', 'Product B'],
        },
        missingFields: ['variantIds'],
        clarifications: [
          {
            key: 'compare_products',
            question:
              'Which 2 or 3 catalog products would you like to compare side by side?',
            options: [],
          },
        ],
        requiresAccount: false,
        summary: 'Select 2–3 products to open side-by-side comparison',
      };
    }

    const picked = resolved.slice(0, 3);
    return {
      actionId: input.actionId,
      status: 'READY_TO_CONFIRM',
      action: {
        type: 'COMPARE_VARIANTS',
        variantIds: picked.map((p) => p.variantId),
        productNames: picked.map((p) => p.name),
      },
      missingFields: [],
      clarifications: [],
      requiresAccount: false,
      summary: `Compare ${picked.map((p) => p.name).join(' vs ')}`,
    };
  }

  private mergeWithPendingProposal(
    llmExtracted: Awaited<
      ReturnType<AiService['extractFollowUpAction']>
    >['data'],
    pendingProposal: ActionProposalDto | undefined,
    pendingParsed: ReturnType<typeof parsePendingActionReply> | undefined,
  ) {
    if (!pendingProposal || !pendingParsed) {
      return llmExtracted;
    }

    const hasParsedAnswer = Boolean(
      pendingParsed.url ||
      pendingParsed.targetPriceMinor !== undefined ||
      pendingParsed.percentDrop !== undefined ||
      pendingParsed.channels ||
      pendingParsed.preferencePatch ||
      pendingParsed.productQuery ||
      pendingParsed.sellerSelection,
    );

    const effectiveType =
      llmExtracted.actionType !== 'NONE'
        ? llmExtracted.actionType
        : hasParsedAnswer
          ? pendingProposal.action.type
          : 'NONE';

    if (effectiveType !== pendingProposal.action.type) {
      return {
        ...llmExtracted,
        sellerSelection: undefined,
        prevSellerIds: undefined,
        prevSellerNames: undefined,
        sellerScopeAnswered: false,
      };
    }

    const prevAction = pendingProposal.action;
    const prevProductQuery =
      'productName' in prevAction &&
      prevAction.productName !== 'Selected product'
        ? prevAction.productName
        : undefined;

    const wasSellerScopeAsked =
      pendingProposal.missingFields.includes('sellerScope');
    const prevSellerIds =
      prevAction.type === 'CREATE_PRICE_ALERT'
        ? (prevAction.sellerIds ?? [])
        : [];
    const prevSellerNames =
      prevAction.type === 'CREATE_PRICE_ALERT'
        ? (prevAction.sellerNames ?? [])
        : [];

    return {
      ...llmExtracted,
      actionType: effectiveType,
      productQuery:
        llmExtracted.productQuery ??
        pendingParsed.productQuery ??
        prevProductQuery,
      url: llmExtracted.url ?? pendingParsed.url,
      targetPriceMinor:
        llmExtracted.targetPriceMinor ??
        pendingParsed.targetPriceMinor ??
        (prevAction.type === 'CREATE_PRICE_ALERT'
          ? prevAction.targetPriceMinor
          : undefined),
      percentDrop:
        llmExtracted.percentDrop ??
        pendingParsed.percentDrop ??
        (prevAction.type === 'CREATE_PRICE_ALERT'
          ? prevAction.percentDrop
          : undefined),
      channels:
        llmExtracted.channels ??
        pendingParsed.channels ??
        (prevAction.type === 'CREATE_PRICE_ALERT'
          ? prevAction.channels
          : undefined),
      preferencePatch:
        llmExtracted.preferencePatch ?? pendingParsed.preferencePatch,
      sellerSelection: pendingParsed.sellerSelection,
      prevSellerIds,
      prevSellerNames,
      sellerScopeAnswered:
        Boolean(pendingParsed.sellerSelection) ||
        (prevAction.type === 'CREATE_PRICE_ALERT' &&
          !wasSellerScopeAsked &&
          prevSellerIds.length > 0),
    };
  }

  private async resolveSingleProductWithAutoCatalog(input: {
    sessionId: string;
    productQuery?: string;
    productUrl?: string;
    sessionProducts: ResolvedProductCandidate[];
    intentProductNames: readonly string[];
    country: string;
    currency: string;
  }): Promise<
    | { kind: 'FOUND'; candidate: ResolvedProductCandidate }
    | { kind: 'AMBIGUOUS'; candidates: ResolvedProductCandidate[] }
    | { kind: 'MISSING' }
  > {
    const direct = await this.resolveSingleProduct(
      input.productQuery,
      input.sessionProducts,
    );
    if (direct.kind !== 'MISSING') {
      return direct;
    }

    if (input.productUrl && this.ingestUrlUseCase) {
      try {
        const ingested = await this.ingestUrlUseCase.ingestUrl({
          url: input.productUrl,
          country: input.country,
          currency: input.currency,
        });
        const ingestedProductId = ingested.decision?.productId;
        if (ingestedProductId) {
          await this.sessions.appendProductIds(input.sessionId, [
            ingestedProductId,
          ]);
          const product = await this.catalog.findProductById(ingestedProductId);
          if (
            product &&
            product.status === 'ACTIVE' &&
            product.defaultVariantId
          ) {
            return {
              kind: 'FOUND',
              candidate: {
                productId: product.id,
                variantId: product.defaultVariantId,
                name: product.name,
                slug: product.slug,
              },
            };
          }
        }
      } catch {
        // Non-fatal: fall back to discovery/clarification below
      }
    }

    const autoTarget =
      input.productQuery?.trim() ||
      (input.intentProductNames.length === 1
        ? input.intentProductNames[0]?.trim()
        : undefined);
    if (!autoTarget || !this.orchestrator) {
      return direct;
    }

    const discoveredIds = await this.orchestrator.discoverAndCatalogProduct({
      query: autoTarget,
      country: input.country,
      currency: input.currency,
    });
    if (discoveredIds.length === 0) {
      return direct;
    }

    await this.sessions.appendProductIds(input.sessionId, discoveredIds);
    for (const id of discoveredIds) {
      const product = await this.catalog.findProductById(id);
      if (product && product.status === 'ACTIVE' && product.defaultVariantId) {
        return {
          kind: 'FOUND',
          candidate: {
            productId: product.id,
            variantId: product.defaultVariantId,
            name: product.name,
            slug: product.slug,
          },
        };
      }
    }

    return direct;
  }

  private buildMissingProductClarification(
    intentProductNames: readonly string[],
    actionLabel: string,
  ) {
    if (intentProductNames.length === 1 && intentProductNames[0]) {
      return {
        key: 'product_url',
        question: `${intentProductNames[0]} is not in your BuyWise catalog yet. Paste a retailer product URL for ${intentProductNames[0]} to catalog it and ${actionLabel}, or type another product name:`,
        options: [],
      };
    }
    if (intentProductNames.length > 1) {
      return {
        key: 'target_product',
        question: `Which product from this session would you like to ${actionLabel}?`,
        options: intentProductNames.slice(0, 4).map((n) => n.slice(0, 120)),
      };
    }
    return {
      key: 'target_product',
      question: `Which product would you like to ${actionLabel}? You can also paste its URL.`,
      options: [],
    };
  }

  private async findLatestPendingProposal(
    sessionId: string,
  ): Promise<ActionProposalDto | undefined> {
    const page = await this.messages.listBySession(sessionId, { limit: 20 });
    for (let i = page.items.length - 1; i >= 0; i -= 1) {
      const proposal = page.items[i]?.actionProposal;
      if (proposal && proposal.status === 'NEEDS_INPUT') {
        return proposal;
      }
    }
    return undefined;
  }

  private async loadSessionProducts(
    productIds: readonly string[],
    intentProductNames: readonly string[],
  ): Promise<ResolvedProductCandidate[]> {
    const out: ResolvedProductCandidate[] = [];
    const seenIds = new Set<string>();
    for (const id of productIds.slice(0, 6)) {
      const product = await this.catalog.findProductById(id);
      if (
        product &&
        product.status === 'ACTIVE' &&
        product.defaultVariantId &&
        !seenIds.has(product.id)
      ) {
        seenIds.add(product.id);
        out.push({
          productId: product.id,
          variantId: product.defaultVariantId,
          name: product.name,
          slug: product.slug,
        });
      }
    }
    for (const name of intentProductNames.slice(0, 4)) {
      const trimmed = name.trim();
      if (!trimmed) continue;
      const alreadyMatched = out.some(
        (p) => p.name.toLowerCase() === trimmed.toLowerCase(),
      );
      if (alreadyMatched) continue;
      const hits = await this.catalog.searchActiveProducts(trimmed, 2);
      for (const product of hits) {
        if (
          product.status === 'ACTIVE' &&
          product.defaultVariantId &&
          !seenIds.has(product.id)
        ) {
          seenIds.add(product.id);
          out.push({
            productId: product.id,
            variantId: product.defaultVariantId,
            name: product.name,
            slug: product.slug,
          });
        }
      }
    }
    return out;
  }

  private async resolveSingleProduct(
    productQuery: string | undefined,
    sessionProducts: ResolvedProductCandidate[],
  ): Promise<
    | { kind: 'FOUND'; candidate: ResolvedProductCandidate }
    | { kind: 'AMBIGUOUS'; candidates: ResolvedProductCandidate[] }
    | { kind: 'MISSING' }
  > {
    const trimmed = productQuery?.trim().toLowerCase();
    if (trimmed) {
      const sessionMatch = sessionProducts.find(
        (p) =>
          p.name.toLowerCase().includes(trimmed) ||
          p.slug.toLowerCase().includes(trimmed),
      );
      if (sessionMatch) {
        return { kind: 'FOUND', candidate: sessionMatch };
      }

      const catalogHits = await this.catalog.searchActiveProducts(
        productQuery?.trim() ?? '',
        5,
      );
      const validHits: ResolvedProductCandidate[] = [];
      for (const p of catalogHits) {
        if (!p.defaultVariantId) continue;
        validHits.push({
          productId: p.id,
          variantId: p.defaultVariantId,
          name: p.name,
          slug: p.slug,
        });
      }

      if (validHits.length === 1 && validHits[0]) {
        return { kind: 'FOUND', candidate: validHits[0] };
      }
      if (validHits.length > 1) {
        const exact = validHits.find((h) => h.name.toLowerCase() === trimmed);
        if (exact) {
          return { kind: 'FOUND', candidate: exact };
        }
        return { kind: 'AMBIGUOUS', candidates: validHits };
      }
    }

    if (sessionProducts.length === 1 && sessionProducts[0]) {
      return { kind: 'FOUND', candidate: sessionProducts[0] };
    }
    if (sessionProducts.length > 1) {
      return { kind: 'AMBIGUOUS', candidates: sessionProducts };
    }
    return { kind: 'MISSING' };
  }

  private async loadAccountPreferenceIfEligible(
    authSession: AuthSessionDto | null,
  ): Promise<UserPreferenceDto | null> {
    if (!authSession || authSession.user.isAnonymous) {
      return null;
    }
    try {
      return await this.meService.getPreferences(authSession);
    } catch {
      return null;
    }
  }

  private toUpsertPreferenceInput(
    patch?: ActionPreferencePatchDto,
  ): Parameters<MeService['upsertPreferences']>[1] {
    if (!patch) {
      return {};
    }
    const notif = patch.notifications;
    return {
      ...(patch.country !== undefined ? { country: patch.country } : {}),
      ...(patch.currency !== undefined ? { currency: patch.currency } : {}),
      ...(patch.budgetSensitivity !== undefined
        ? { budgetSensitivity: patch.budgetSensitivity }
        : {}),
      ...(patch.longevityPreference !== undefined
        ? { longevityPreference: patch.longevityPreference }
        : {}),
      ...(patch.repairabilityImportance !== undefined
        ? { repairabilityImportance: patch.repairabilityImportance }
        : {}),
      ...(patch.warrantyImportance !== undefined
        ? { warrantyImportance: patch.warrantyImportance }
        : {}),
      ...(patch.localSellerPreference !== undefined
        ? { localSellerPreference: patch.localSellerPreference }
        : {}),
      ...(patch.premiumPreference !== undefined
        ? { premiumPreference: patch.premiumPreference }
        : {}),
      ...(notif
        ? {
            notifications: {
              email: notif.email ?? true,
              webPush: notif.webPush ?? false,
              inApp: notif.inApp ?? true,
            },
          }
        : {}),
    };
  }

  private async loadAvailableSellers(
    productId: string,
    variantId: string,
    country: string,
  ): Promise<Array<{ sellerId: string; sellerName: string }>> {
    if (!this.listingsService) {
      return [];
    }
    try {
      const { items } = await this.listingsService.getProductListings(
        productId,
        {
          variantId,
          country,
          sort: 'price',
        },
      );
      const seen = new Set<string>();
      const sellers: Array<{ sellerId: string; sellerName: string }> = [];
      for (const item of items) {
        if (!item.sellerId || seen.has(item.sellerId)) {
          continue;
        }
        seen.add(item.sellerId);
        let sellerName = item.sellerId;
        try {
          sellerName = new URL(item.canonicalUrl).hostname.replace(
            /^www\./i,
            '',
          );
        } catch {
          sellerName = item.sellerId;
        }
        sellers.push({ sellerId: item.sellerId, sellerName });
      }
      return sellers;
    } catch {
      return [];
    }
  }

  private requireActor(authSession: AuthSessionDto | null): {
    userId: string;
    isAnonymous: boolean;
  } {
    if (!authSession) {
      throw new ResearchUnauthorizedError();
    }
    return {
      userId: authSession.user.id,
      isAnonymous: Boolean(authSession.user.isAnonymous),
    };
  }
}
