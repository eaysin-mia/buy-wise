import type { ImportanceLevel } from '@buywise/dtos';
import type {
  ParsedRequirementDto,
  ProductFitDto,
  QueryIntentDto,
  ReportSectionDraftDto,
  SynthesizedClaimDto,
} from '@buywise/dtos/ai';
import type { EvidenceDto } from '@buywise/dtos/evidence';
import type { PublicListingItemDto } from '@buywise/dtos/listings';
import type { VariantPriceSummaryDto } from '@buywise/dtos/prices';
import type {
  ClarificationAnswersDto,
  ClarificationQuestionDto,
  QueryInputType,
  ReportBlockDto,
  ReportNoticeDto,
  ReportPriceSnapshotItemDto,
  ReportSourceCitationDto,
  ReportVerdict,
  ResearchMode,
  ResearchReportDto,
  ResearchSessionIntentDto,
  ResearchStage,
  ResearchStageStateDto,
} from '@buywise/dtos/research';
import type { SourceDto } from '@buywise/dtos/sources';

export const REPORT_SCHEMA_VERSION = 2;
export const RESEARCH_STALE_TIMEOUT_MS = 10 * 60 * 1000;
export const REPORT_STALE_WINDOW_MS = 6 * 60 * 60 * 1000;
export const PRICE_FRESHNESS_MS = 6 * 60 * 60 * 1000;
export const REVIEW_FRESHNESS_MS = 7 * 24 * 60 * 60 * 1000;
export const SPEC_FRESHNESS_MS = 30 * 24 * 60 * 60 * 1000;
export const IDEMPOTENCY_WINDOW_MS = 24 * 60 * 60 * 1000;
export const GUEST_QUOTA_WINDOW_MS = 60 * 60 * 1000;
export const REGISTERED_QUOTA_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface ClarificationEvaluationInput {
  readonly inputType: QueryInputType;
  readonly rawInput: string;
  readonly parsedIntent: QueryIntentDto;
  readonly attachedProductIds: readonly string[];
  readonly explicitRequirements: readonly ParsedRequirementDto[];
}

export interface ApplyClarificationsInput {
  readonly intent: ResearchSessionIntentDto;
  readonly clarifications: readonly ClarificationQuestionDto[];
  readonly answers?: ClarificationAnswersDto;
  readonly skip: boolean;
}

export interface AppliedClarificationsResult {
  readonly intent: ResearchSessionIntentDto;
  readonly clarifications: ClarificationQuestionDto[];
}

export interface VerifiedNumbersInput {
  readonly listings: readonly PublicListingItemDto[];
  readonly priceSummaries: readonly VariantPriceSummaryDto[];
  readonly evidence: readonly EvidenceDto[];
  readonly currency: string;
}

export const ORDERED_RESEARCH_STAGES: readonly ResearchStage[] = [
  'IDENTIFY_PRODUCT',
  'FIND_SELLERS',
  'COLLECT_PRICES',
  'COLLECT_SPECS',
  'COLLECT_REVIEWS',
  'COLLECT_COMMUNITY',
  'FIND_ALTERNATIVES',
  'ANALYZE',
  'BUILD_REPORT',
];

export interface PipelineModeConfig {
  readonly runReviews: boolean;
  readonly runCommunity: boolean;
  readonly runAlternatives: boolean;
}

const PIPELINE_MODES: Readonly<Record<string, PipelineModeConfig>> = {
  QUICK: {
    runReviews: false,
    runCommunity: false,
    runAlternatives: false,
  },
};

const DEFAULT_PIPELINE_MODE_CONFIG: PipelineModeConfig = {
  runReviews: true,
  runCommunity: true,
  runAlternatives: true,
};

export function getPipelineModeConfig(mode: string): PipelineModeConfig {
  return PIPELINE_MODES[mode] ?? DEFAULT_PIPELINE_MODE_CONFIG;
}

export function createInitialStages(): ResearchStageStateDto[] {
  return ORDERED_RESEARCH_STAGES.map((key) => ({
    key,
    status: 'PENDING',
  }));
}

export function extractUrlHostname(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
}

const ADVISORY_OR_POLICY_QUERY_RE =
  /\b(unofficial|official\s+vs|neir|imei|emi|installment|wait\s+for\s+(a\s+)?sale|worth\s+waiting|kinle|parthokko|original|authentic|problem\s+hobe|ki\s+problem|ki\s+risk)\b/i;

export function buildClarificationsForQuery(
  input: ClarificationEvaluationInput,
): ClarificationQuestionDto[] {
  if (input.inputType !== 'NATURAL_LANGUAGE') {
    return [];
  }
  if (
    input.attachedProductIds.length > 0 ||
    input.parsedIntent.productNames.length > 0 ||
    ADVISORY_OR_POLICY_QUERY_RE.test(input.rawInput)
  ) {
    return [];
  }

  if (input.parsedIntent.clarifications !== undefined) {
    return input.parsedIntent.clarifications.slice(0, 3).map((item) => ({
      key: item.key,
      question: item.question,
      options: item.options,
    }));
  }

  const questions: ClarificationQuestionDto[] = [];
  const hasBudget =
    input.parsedIntent.budget?.maxMinor !== undefined ||
    input.parsedIntent.budget?.minMinor !== undefined;
  const hasConstraints =
    input.parsedIntent.usage.length > 0 ||
    input.parsedIntent.requirements.length > 0 ||
    input.explicitRequirements.length > 0;
  const hasCategory = Boolean(input.parsedIntent.categoryText);
  const lowConfidence = input.parsedIntent.parseConfidence < 0.7;

  if (hasCategory && hasBudget) {
    return [];
  }

  if (!hasBudget && (lowConfidence || !hasConstraints)) {
    questions.push({
      key: 'budget',
      question: `What is your target budget range (${input.parsedIntent.country})?`,
      options: ['Budget', 'Mid-range', 'Flagship / No strict cap'],
    });
  }

  if (!hasConstraints) {
    questions.push({
      key: 'primary_use',
      question: 'What will you primarily use this product for?',
      options: [
        'Everyday & portability',
        'Work & productivity',
        'Gaming / heavy performance',
        'Travel & battery life',
      ],
    });
  }

  if (
    questions.length < 3 &&
    (!hasCategory || input.parsedIntent.priorities.length === 0) &&
    lowConfidence
  ) {
    questions.push({
      key: 'priority',
      question: 'Which factor matters most to you?',
      options: ['Value for money', 'Longevity & warranty', 'Top performance'],
    });
  }

  return questions.slice(0, 3);
}

export function applyClarificationAnswers(
  input: ApplyClarificationsInput,
): AppliedClarificationsResult {
  const answers = input.skip ? {} : (input.answers ?? {});
  const updatedClarifications = input.clarifications.map((item) => {
    const answer = answers[item.key]?.trim();
    return answer ? { ...item, answer } : item;
  });

  if (input.skip || Object.keys(answers).length === 0) {
    return {
      intent: input.intent,
      clarifications: updatedClarifications,
    };
  }

  const usage = [...input.intent.usage];
  const requirements = [...input.intent.requirements];
  const priorities = [...input.intent.priorities];

  const primaryUse = answers.primary_use?.trim();
  if (primaryUse && !usage.includes(primaryUse)) {
    usage.push(primaryUse);
  }

  const priority = answers.priority?.trim();
  if (priority) {
    const level: ImportanceLevel = 'HIGH';
    priorities.push({ attribute: priority, level });
  }

  const budgetAnswer = answers.budget?.trim();
  if (budgetAnswer) {
    requirements.push({
      key: 'budget_tier',
      label: budgetAnswer,
      type: 'SOFT_PREFERENCE',
      value: budgetAnswer,
    });
  }

  return {
    intent: {
      ...input.intent,
      usage: usage.slice(0, 20),
      requirements: requirements.slice(0, 20),
      priorities: priorities.slice(0, 20),
    },
    clarifications: updatedClarifications,
  };
}

export function isWithinFreshness(
  isoTimestamp: string | undefined,
  freshnessMs: number,
  nowMs = Date.now(),
): boolean {
  if (!isoTimestamp) {
    return false;
  }
  const parsedMs = Date.parse(isoTimestamp);
  if (!Number.isFinite(parsedMs)) {
    return false;
  }
  return nowMs - parsedMs <= freshnessMs;
}

export function formatMajorPrice(priceMinor: number, currency: string): string {
  const exp =
    currency === 'JPY' || currency === 'KRW' || currency === 'VND' ? 0 : 2;
  const factor = 10 ** exp;
  return `${currency} ${(priceMinor / factor).toFixed(exp)}`;
}

export function buildVerifiedNumbersMap(
  input: VerifiedNumbersInput,
): Record<string, string | number> {
  const numbers: Record<string, string | number> = {
    offer_count: input.listings.length,
    evidence_count: input.evidence.length,
    spec_count: input.evidence.filter((e) => e.subject === 'SPECIFICATION')
      .length,
    'count:offers': input.listings.length,
    'count:evidence': input.evidence.length,
    'count:specs': input.evidence.filter((e) => e.subject === 'SPECIFICATION')
      .length,
  };

  for (const listing of input.listings) {
    if (
      listing.status === 'ACTIVE' &&
      listing.current.priceMinor !== undefined
    ) {
      numbers[`money:${listing.id}`] = formatMajorPrice(
        listing.current.priceMinor,
        listing.currency,
      );
    }
  }

  const lowestListing = input.listings
    .filter((l) => l.status === 'ACTIVE' && l.current.priceMinor !== undefined)
    .sort(
      (a, b) =>
        (a.current.priceMinor ?? Number.MAX_SAFE_INTEGER) -
        (b.current.priceMinor ?? Number.MAX_SAFE_INTEGER),
    )[0];

  if (lowestListing?.current.priceMinor !== undefined) {
    numbers.lowest_price_minor = lowestListing.current.priceMinor;
    numbers.lowest_price = formatMajorPrice(
      lowestListing.current.priceMinor,
      lowestListing.currency,
    );
  }

  const primarySummary = input.priceSummaries[0];
  if (primarySummary?.currentLowest) {
    numbers.summary_lowest = formatMajorPrice(
      primarySummary.currentLowest.priceMinor,
      input.currency,
    );
  }
  if (primarySummary?.allTime.lowestMinor !== undefined) {
    numbers.all_time_low = formatMajorPrice(
      primarySummary.allTime.lowestMinor,
      input.currency,
    );
  }
  if (primarySummary?.windows.d30?.avgMinor !== undefined) {
    numbers.d30_avg = formatMajorPrice(
      primarySummary.windows.d30.avgMinor,
      input.currency,
    );
  }

  return numbers;
}

export function collectReportEvidenceIds(
  report: Pick<ResearchReportDto, 'fit' | 'blocks'>,
): string[] {
  const ids = new Set<string>();
  for (const block of report.blocks ?? []) {
    if (block.type === 'verdict') {
      for (const id of block.headline.evidenceIds) {
        ids.add(id);
      }
      if (block.condition) {
        for (const id of block.condition.evidenceIds) {
          ids.add(id);
        }
      }
      for (const c of [...block.reasons, ...block.tradeoffs]) {
        for (const id of c.evidenceIds) {
          ids.add(id);
        }
      }
    } else if (
      block.type === 'summary' ||
      block.type === 'price' ||
      block.type === 'sellers' ||
      block.type === 'specs' ||
      block.type === 'issues' ||
      block.type === 'alternatives'
    ) {
      for (const c of block.claims) {
        for (const id of c.evidenceIds) {
          ids.add(id);
        }
      }
    } else if (block.type === 'conflict') {
      for (const id of block.evidenceIds) {
        ids.add(id);
      }
    } else if (block.type === 'fit') {
      for (const fitItem of block.items) {
        for (const item of [...fitItem.passed, ...fitItem.tradeoffs]) {
          for (const id of item.evidenceIds) {
            ids.add(id);
          }
        }
      }
    }
  }
  for (const fitItem of report.fit) {
    for (const item of [...fitItem.passed, ...fitItem.tradeoffs]) {
      for (const id of item.evidenceIds) {
        ids.add(id);
      }
    }
  }
  return [...ids];
}

export interface ComputeReportNoticesInput {
  readonly rawInput?: string;
  readonly listings: readonly PublicListingItemDto[];
  readonly priceSummaries: readonly VariantPriceSummaryDto[];
  readonly evidence: readonly EvidenceDto[];
  readonly requirements: readonly ParsedRequirementDto[];
  readonly fit: readonly ProductFitDto[];
  readonly partialSourcesCount?: number;
}

export function computeReportNotices(
  input: ComputeReportNoticesInput,
): ReportNoticeDto[] {
  const notices: ReportNoticeDto[] = [];

  const hasLocalEvidence = input.evidence.some((ev) => {
    if (
      ev.sourceType === 'RETAILER' ||
      ev.sourceType === 'OFFICIAL_RETAILER' ||
      ev.sourceType === 'PRICE_AGGREGATOR'
    ) {
      return true;
    }
    const text = `${ev.url} ${ev.claim}`.toLowerCase();
    return /\.(bd|com\.bd)\b|bangladesh|\bbdt\b|৳|\btaka\b|mobiledokan|bdstall|startech|dazzle|ryans|techlandbd|applegadgetsbd|gadgetandgear|pickaboo|sumashtech|mcsolution|pchouse|binarylogic|skyland|transcomdigital|waltonplaza|kryinternational|rangsemart|othoba/.test(
      text,
    );
  });

  if (input.listings.length === 0 && !hasLocalEvidence) {
    notices.push({
      code: 'NO_LOCAL_LISTINGS',
      message: 'No active local seller listings were found for this query.',
    });
  } else if (input.listings.length === 0 && hasLocalEvidence) {
    notices.push({
      code: 'PRICES_UNDATED',
      message:
        'Local prices come from web store/aggregator pages without verified live stock timestamps.',
    });
  } else if (
    input.listings.some((listing) => listing.current.capturedAtKnown === false)
  ) {
    notices.push({
      code: 'PRICES_UNDATED',
      message:
        'Some retailer pages did not publish a price update date; check timestamps show when BuyWise last crawled them.',
    });
  }

  if (
    input.listings.some((listing) => listing.match.state === 'NEEDS_REVIEW')
  ) {
    notices.push({
      code: 'LISTING_NEEDS_REVIEW',
      message:
        'One or more seller offers have uncertain variant matching and should be verified on the store page.',
    });
  }

  if (
    input.listings.some(
      (listing) => listing.match.result === 'DIFFERENT_VARIANT',
    )
  ) {
    notices.push({
      code: 'VARIANT_UNCLEAR',
      message:
        'Listings may mix different variants (such as 4G vs 5G or storage tiers); confirm the exact model on the box.',
    });
  }

  if ((input.partialSourcesCount ?? 0) > 0) {
    notices.push({
      code: 'SOURCE_PARTIAL',
      message:
        'One or more source pages were reachable, but structured price extraction failed.',
    });
  }

  const hasPriceSpike = input.priceSummaries.some((summary) => {
    const current = summary.currentLowest?.priceMinor;
    const avg30 = summary.windows.d30?.avgMinor;
    return (
      current !== undefined && avg30 !== undefined && current > avg30 * 1.15
    );
  });
  if (hasPriceSpike) {
    notices.push({
      code: 'PRICE_RISE',
      message:
        'Current lowest price is more than 15% above the 30-day average.',
    });
  }

  if (
    input.rawInput &&
    /\b(wait for sale|price drop|will .* drop|black friday|eid sale)\b/i.test(
      input.rawInput,
    ) &&
    input.priceSummaries.length === 0
  ) {
    notices.push({
      code: 'CANNOT_PREDICT',
      message:
        'BuyWise cannot predict future sales without sufficient local price history.',
    });
  }

  if (
    input.rawInput &&
    /\b(is it original|is this original|authentic|fake|real or fake|imei)\b/i.test(
      input.rawInput,
    )
  ) {
    notices.push({
      code: 'CANNOT_VERIFY',
      message:
        'BuyWise cannot verify seller authenticity or specific unit IMEI/serial numbers.',
    });
  }

  if (input.evidence.length < 3) {
    notices.push({
      code: 'THIN_EVIDENCE',
      message:
        'Limited verified evidence was available; treat conclusions cautiously.',
    });
  }

  const hasHardConstraint = input.requirements.some(
    (req) => req.type === 'HARD_CONSTRAINT',
  );
  if (hasHardConstraint && input.fit.length === 0) {
    notices.push({
      code: 'HARD_CONSTRAINT_UNVERIFIED',
      message:
        'One or more hard requirements could not be verified from available specifications.',
    });
  }

  return notices.slice(0, 10);
}

export interface BuildReportBlocksInput {
  readonly verdict: ReportVerdict;
  readonly condition?: SynthesizedClaimDto;
  readonly sections: readonly ReportSectionDraftDto[];
  readonly fit: readonly ProductFitDto[];
  readonly notices: readonly ReportNoticeDto[];
  readonly needsCheck?: readonly string[];
  readonly followups?: readonly string[];
}

export function buildFollowUpSearchQuery(
  sessionRawInput: string,
  followUpContent: string,
): string {
  const followUp = followUpContent.trim();
  const base = sessionRawInput.trim();
  if (!base) {
    return followUp;
  }

  const baseTokens = new Set(
    base
      .toLowerCase()
      .split(/\W+/)
      .filter((t) => t.length > 3),
  );
  const followUpTokens = followUp
    .toLowerCase()
    .split(/\W+/)
    .filter((t) => t.length > 0);
  const sharesEntity = followUpTokens.some((t) => baseTokens.has(t));
  if (sharesEntity || followUpTokens.length >= 5) {
    return followUp;
  }

  const isGenericAttributeQuestion =
    /\b(price|cost|spec|specs|battery|camera|display|warranty|seller|sellers|buy|issue|issues|problem|problems|review|reviews|pros|cons|worth)\b/i.test(
      followUp,
    );
  return isGenericAttributeQuestion ? `${base} ${followUp}` : followUp;
}

export function buildReportBlocks(
  input: BuildReportBlocksInput,
): ReportBlockDto[] {
  const blocks: ReportBlockDto[] = [];

  for (const notice of input.notices) {
    blocks.push({
      type: 'notice',
      code: notice.code,
      ...(notice.message ? { message: notice.message } : {}),
    });
  }

  const execSection = input.sections.find((s) => s.key === 'EXECUTIVE_SUMMARY');
  const headlineClaim: SynthesizedClaimDto = execSection?.claims[0] ?? {
    text: execSection?.body ?? `Verdict: ${input.verdict}`,
    support: 'PARTIAL',
    claimKind: 'AI_DERIVED',
    evidenceIds: [],
  };

  blocks.push({
    type: 'verdict',
    verdict: input.verdict,
    headline: headlineClaim,
    ...(input.condition ? { condition: input.condition } : {}),
    reasons: execSection?.claims.slice(1, 5) ?? [],
    tradeoffs: [],
  });

  const sectionBlockMap: Partial<
    Record<
      ReportSectionDraftDto['key'],
      'summary' | 'price' | 'sellers' | 'specs' | 'issues' | 'alternatives'
    >
  > = {
    EXECUTIVE_SUMMARY: 'summary',
    PRODUCT_OVERVIEW: 'summary',
    CURRENT_PRICES: 'price',
    PRICE_HISTORY: 'price',
    SELLERS: 'sellers',
    SPECIFICATIONS: 'specs',
    CUSTOMER_FEEDBACK: 'issues',
    PROFESSIONAL_REVIEWS: 'issues',
    COMMUNITY_FEEDBACK: 'issues',
    RECURRING_ISSUES: 'issues',
    ALTERNATIVES: 'alternatives',
  };

  const sectionOrder: readonly ReportSectionDraftDto['key'][] = [
    'PRODUCT_OVERVIEW',
    'CURRENT_PRICES',
    'SELLERS',
    'EXECUTIVE_SUMMARY',
    'ALTERNATIVES',
    'CUSTOMER_FEEDBACK',
    'PROFESSIONAL_REVIEWS',
    'COMMUNITY_FEEDBACK',
    'RECURRING_ISSUES',
    'SPECIFICATIONS',
    'PRICE_HISTORY',
    'WARRANTY',
    'TOTAL_COST',
    'USER_ANALYSIS',
  ];

  const orderedSections = [...input.sections].sort((a, b) => {
    const ai = sectionOrder.indexOf(a.key);
    const bi = sectionOrder.indexOf(b.key);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });

  for (const section of orderedSections) {
    const blockType = sectionBlockMap[section.key];
    if (!blockType) {
      continue;
    }
    blocks.push({
      type: blockType,
      title: section.title,
      body: section.body,
      claims: section.claims.slice(0, 20),
    });
  }

  if (input.fit.length > 0) {
    blocks.push({
      type: 'fit',
      items: input.fit.slice(0, 10),
    });
  }

  if (input.needsCheck && input.needsCheck.length > 0) {
    blocks.push({
      type: 'needs_check',
      items: input.needsCheck.slice(0, 10),
    });
  }

  if (input.followups && input.followups.length > 0) {
    blocks.push({
      type: 'followups',
      suggestions: input.followups.slice(0, 6),
    });
  }

  return blocks.slice(0, 30);
}

export function buildReportSourceCitations(
  evidenceList: readonly EvidenceDto[],
  sourcesById: ReadonlyMap<string, SourceDto>,
): ReportSourceCitationDto[] {
  const seen = new Set<string>();
  const citations: ReportSourceCitationDto[] = [];

  for (const ev of evidenceList) {
    if (seen.has(ev.id) || ev.status === 'RETRACTED') {
      continue;
    }
    seen.add(ev.id);
    const source = sourcesById.get(ev.sourceId);
    citations.push({
      evidenceId: ev.id,
      sourceId: ev.sourceId,
      sourceName: source?.name ?? 'Verified Source',
      sourceDomain: source?.domain ?? 'unknown',
      url: ev.url,
      claim: ev.claim,
      claimKind: ev.claimKind,
      confidence: ev.confidence,
      ...(source?.monetization ? { monetization: source.monetization } : {}),
      observedAt: ev.observedAt,
    });
  }

  return citations;
}

export function toPriceSnapshotItems(
  listings: readonly PublicListingItemDto[],
): ReportPriceSnapshotItemDto[] {
  const snapshots: ReportPriceSnapshotItemDto[] = [];
  for (const listing of listings) {
    if (!listing.variantId || listing.current.priceMinor === undefined) {
      continue;
    }
    snapshots.push({
      variantId: listing.variantId,
      listingId: listing.id,
      sellerId: listing.sellerId,
      priceMinor: listing.current.priceMinor,
      currency: listing.currency,
      observedAt: listing.lastCheckedAt || listing.current.lastChangedAt,
    });
    if (snapshots.length >= 50) {
      break;
    }
  }
  return snapshots;
}

const SLASH_MODE_MAP: Readonly<Record<string, ResearchMode>> = {
  '/quick': 'QUICK',
  '/compare': 'COMPARE',
  '/alternatives': 'ALTERNATIVES',
  '/deep': 'DEEP',
};

const SLASH_PREFIX_RE =
  /^(\/(?:quick|compare|alternatives|deep|prices|specs|reviews))\b(?:\s+([\s\S]*))?$/i;

/**
 * Strips an accidental leading `/command` prefix from user input and maps
 * mode commands (`/quick`, `/compare`, `/alternatives`, `/deep`) when found.
 */
export function normalizeLeadingSlashCommand(
  rawInput: string,
  requestedMode: ResearchMode,
): { readonly rawInput: string; readonly mode: ResearchMode } {
  const trimmed = rawInput.trim();
  const match = SLASH_PREFIX_RE.exec(trimmed);
  if (!match) {
    return { rawInput: trimmed, mode: requestedMode };
  }

  const command = match[1]?.toLowerCase() ?? '';
  const remainder = (match[2] ?? '').trim();
  const mappedMode = SLASH_MODE_MAP[command] ?? requestedMode;

  return {
    rawInput: remainder.length > 0 ? remainder : trimmed,
    mode: mappedMode,
  };
}
