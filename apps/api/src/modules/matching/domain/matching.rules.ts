import type {
  Condition,
  MatchMethod,
  MatchResult,
  MatchState,
} from '@buywise/dtos';
import type { ProductDto, ProductVariantDto } from '@buywise/dtos/catalog';
import type {
  EntityMatchDecisionDto,
  ListingFlagDecisionDto,
  MatchCandidateInputDto,
} from '@buywise/dtos/matching';
import {
  buildCanonicalVariantKey,
  normalizeName,
  normalizeOptionValue,
} from '#modules/catalog/domain/catalog.normalizers.js';

const ACCESSORY_KEYWORDS = [
  'case for',
  'cover for',
  'silicone cover',
  'protective case',
  'carrying case',
  'screen protector',
  'tempered glass',
  'replacement earpad',
  'earpads',
  'ear tips',
  'eartips',
  'charging cable',
  'usb cable',
  'power adapter',
  'wall charger',
  'replacement battery',
  'keyboard skin',
  'sleeve for',
  'strap for',
  'stand for',
];

const BUNDLE_KEYWORDS = [
  'bundle',
  'combo pack',
  'with free',
  '+ case',
  '+ charger',
  '+ earbuds',
  'starter kit',
];

export function isAccessoryOrPartTitle(title: string): boolean {
  const norm = normalizeName(title);
  return ACCESSORY_KEYWORDS.some((kw) => norm.includes(kw));
}

export function isBundleTitle(title: string): boolean {
  const norm = normalizeName(title);
  return BUNDLE_KEYWORDS.some((kw) => norm.includes(kw));
}

export function detectTitleCondition(
  title: string,
  explicitCondition: Condition,
): Condition {
  if (explicitCondition !== 'NEW') {
    return explicitCondition;
  }
  const norm = normalizeName(title);
  if (norm.includes('refurbished') || norm.includes('renewed')) {
    return 'REFURBISHED';
  }
  if (norm.includes('open box') || norm.includes('open-box')) {
    return 'OPEN_BOX';
  }
  if (
    norm.includes('pre-owned') ||
    norm.includes('second hand') ||
    norm.includes('second-hand') ||
    norm.includes('used -')
  ) {
    return 'USED';
  }
  return 'NEW';
}

export function selectVariantForCandidate(input: {
  variants: ProductVariantDto[];
  attributes: Record<string, string>;
  title: string;
}): {
  variantId?: string;
  matchedExact: boolean;
  candidateVariantIds: string[];
} {
  const activeVariants = input.variants.filter((v) => v.status !== 'MERGED');
  if (activeVariants.length === 0) {
    return { matchedExact: false, candidateVariantIds: [] };
  }

  const attrEntries = Object.entries(input.attributes).map(([key, value]) => ({
    key: key.trim().toLowerCase(),
    value,
    displayValue: value,
  }));

  if (attrEntries.length > 0) {
    const candidateKey = buildCanonicalVariantKey(attrEntries);
    const keyMatch = activeVariants.find((v) => v.variantKey === candidateKey);
    if (keyMatch) {
      return {
        variantId: keyMatch.id,
        matchedExact: true,
        candidateVariantIds: [keyMatch.id],
      };
    }
  }

  const normalizedTitle = normalizeOptionValue(input.title);
  const tokenMatched = activeVariants.filter((variant) => {
    if (variant.options.length === 0) return false;
    return variant.options.every((opt) =>
      normalizedTitle.includes(normalizeOptionValue(opt.value)),
    );
  });

  if (tokenMatched.length === 1 && tokenMatched[0]) {
    return {
      variantId: tokenMatched[0].id,
      matchedExact: true,
      candidateVariantIds: [tokenMatched[0].id],
    };
  }

  if (activeVariants.length === 1 && activeVariants[0]?.isDefault) {
    return {
      variantId: activeVariants[0].id,
      matchedExact: true,
      candidateVariantIds: [activeVariants[0].id],
    };
  }

  return {
    matchedExact: false,
    candidateVariantIds: (tokenMatched.length > 0
      ? tokenMatched
      : activeVariants
    )
      .slice(0, 10)
      .map((v) => v.id),
  };
}

function containsWordToken(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`).test(haystack);
}

export function hasBrandOrModelContradiction(input: {
  title: string;
  candidateBrandName?: string;
  product: ProductDto;
  expectedBrandName?: string;
  knownBrandNames: readonly string[];
}): boolean {
  const titleLower = normalizeName(input.title);
  const expectedBrand = input.expectedBrandName
    ? normalizeName(input.expectedBrandName)
    : undefined;

  if (input.candidateBrandName && expectedBrand) {
    if (normalizeName(input.candidateBrandName) !== expectedBrand) {
      return true;
    }
  }

  if (expectedBrand) {
    for (const otherBrand of input.knownBrandNames) {
      const otherLower = normalizeName(otherBrand);
      if (
        otherLower !== expectedBrand &&
        containsWordToken(titleLower, otherLower)
      ) {
        return true;
      }
    }
  }

  if (input.product.modelNumber) {
    const expectedModel = normalizeName(input.product.modelNumber);
    const compactTitle = titleLower.replace(/[\s-]+/g, '');
    const compactModel = expectedModel.replace(/[\s-]+/g, '');
    if (
      expectedModel.length >= 3 &&
      !compactTitle.includes(compactModel) &&
      !titleLower.includes(normalizeName(input.product.name))
    ) {
      return true;
    }
  }

  return false;
}

function extractGenerationModel(title: string): string | undefined {
  const galaxyMatch = title.match(/\b(?:galaxy\s+)?s(\d{2})\b/i);
  if (galaxyMatch?.[1]) return `s${galaxyMatch[1]}`;
  const xmMatch = title.match(/\b(?:xm|wf)-?(\d)\b/i);
  if (xmMatch?.[1]) return `${xmMatch[0]}`.toLowerCase();
  return undefined;
}

export function detectDifferentGeneration(input: {
  title: string;
  candidateModelNumber?: string;
  product: ProductDto;
}): boolean {
  let candidateModel = input.candidateModelNumber;
  if (!candidateModel) {
    candidateModel = extractGenerationModel(input.title);
  }
  const productModel = input.product.modelNumber;
  if (!candidateModel || !productModel) return false;
  const normalize = (value: string) =>
    value.toLowerCase().replace(/[^a-z0-9]/g, '');
  return normalize(candidateModel) !== normalize(productModel);
}

export function buildMatchDecision(input: {
  candidate: MatchCandidateInputDto;
  matchedProduct?: ProductDto;
  expectedBrandName?: string;
  knownBrandNames: readonly string[];
  variants: ProductVariantDto[];
  preferredVariantId?: string;
  method: MatchMethod;
  identifierCollision?: boolean;
}): EntityMatchDecisionDto {
  if (isAccessoryOrPartTitle(input.candidate.title)) {
    return {
      rejected: true,
      rejectReason: 'ACCESSORY_OR_PART',
      result: 'INSUFFICIENT_INFO',
      state: 'UNMATCHED',
      method: input.method,
      confidence: 0,
      reasons: ['Detected accessory or spare-part title'],
      candidateVariantIds: [],
      flags: [],
    };
  }

  const effectiveCondition = detectTitleCondition(
    input.candidate.title,
    input.candidate.condition,
  );
  const bundleDetected = isBundleTitle(input.candidate.title);
  const flags: ListingFlagDecisionDto[] = [];
  const reasons: string[] = [];

  if (effectiveCondition !== 'NEW') {
    flags.push({
      code: 'USED_OR_REFURBISHED',
      severity: 'WARNING',
      detail: `Offer condition classified as ${effectiveCondition}`,
    });
  }

  if (!input.matchedProduct) {
    return {
      rejected: false,
      result: 'INSUFFICIENT_INFO',
      state: 'UNMATCHED',
      method: input.method,
      confidence: 0.15,
      reasons: ['No canonical product match found'],
      candidateVariantIds: [],
      flags,
    };
  }

  const generationMismatch = detectDifferentGeneration({
    title: input.candidate.title,
    candidateModelNumber: input.candidate.modelNumber,
    product: input.matchedProduct,
  });
  const hasConflict =
    !generationMismatch &&
    (Boolean(input.identifierCollision) ||
      hasBrandOrModelContradiction({
        title: input.candidate.title,
        candidateBrandName: input.candidate.brandName,
        product: input.matchedProduct,
        expectedBrandName: input.expectedBrandName,
        knownBrandNames: input.knownBrandNames,
      }));

  let result: MatchResult = 'SAME_PRODUCT';

  if (hasConflict) {
    result = 'INSUFFICIENT_INFO';
    flags.push({
      code: 'SPEC_MISMATCH',
      severity: 'WARNING',
      detail: 'Offer title/brand conflicts with matched product identifier',
    });
    reasons.push('Identifier/title contradiction requires manual review');
  }

  let variantResolution: {
    variantId?: string;
    matchedExact: boolean;
    candidateVariantIds: string[];
  };
  if (input.preferredVariantId) {
    variantResolution = {
      variantId: input.preferredVariantId,
      matchedExact: true,
      candidateVariantIds: [input.preferredVariantId],
    };
  } else {
    variantResolution = selectVariantForCandidate({
      variants: input.variants,
      attributes: input.candidate.attributes,
      title: input.candidate.title,
    });
  }

  if (!hasConflict && generationMismatch) {
    result = 'DIFFERENT_GENERATION';
    reasons.push('Candidate model belongs to a different generation');
  } else if (bundleDetected) {
    result = 'BUNDLE';
    reasons.push('Detected multi-item bundle listing');
  } else if (effectiveCondition !== 'NEW') {
    result = 'REFURBISHED_OR_USED';
  } else if (!hasConflict && !variantResolution.matchedExact) {
    result = 'DIFFERENT_VARIANT';
    reasons.push(
      'Matched product but exact variant could not be disambiguated',
    );
  }

  let state: MatchState = 'AUTO_ACCEPTED';
  let confidence = input.method === 'IDENTIFIER_EXACT' ? 0.96 : 0.85;

  if (hasConflict) {
    state = 'NEEDS_REVIEW';
    confidence = 0.45;
  } else if (
    detectDifferentGeneration({
      title: input.candidate.title,
      candidateModelNumber: input.candidate.modelNumber,
      product: input.matchedProduct,
    })
  ) {
    state = 'NEEDS_REVIEW';
    confidence = 0.45;
  } else if (!variantResolution.variantId || !variantResolution.matchedExact) {
    state = 'UNMATCHED';
    confidence = 0.55;
  } else if (bundleDetected) {
    const matchedVariant = input.variants.find(
      (v) => v.id === variantResolution.variantId,
    );
    if (!matchedVariant?.isBundle) {
      state = 'NEEDS_REVIEW';
      confidence = 0.6;
      reasons.push('Bundle listing matched against non-bundle variant');
    }
  } else if (
    input.method !== 'IDENTIFIER_EXACT' &&
    input.method !== 'MODEL_NUMBER'
  ) {
    state = 'NEEDS_REVIEW';
    confidence = 0.7;
  }

  if (reasons.length === 0) {
    reasons.push(`Matched via ${input.method}`);
  }

  const resultRecord: EntityMatchDecisionDto = {
    rejected: false,
    productId: input.matchedProduct.id,
    result,
    state,
    method: input.method,
    confidence,
    reasons,
    candidateVariantIds: variantResolution.candidateVariantIds,
    flags,
  };
  if (state !== 'UNMATCHED' && variantResolution.variantId) {
    resultRecord.variantId = variantResolution.variantId;
  }
  return resultRecord;
}
