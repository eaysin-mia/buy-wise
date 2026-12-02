import type {
  FitItemBadgeDto,
  FollowUpOutputDto,
  ResearchSynthesizerOutputDto,
  SynthesizedClaimDto,
} from '@buywise/dtos/ai';

export const UNVERIFIED_CLAIM_FALLBACK = 'Information not verified';
export const MAX_MESSAGE_EVIDENCE_IDS = 20;

export function filterEvidenceIds(
  ids: readonly string[],
  validEvidenceIds: ReadonlySet<string>,
): string[] {
  return ids
    .filter((id) => validEvidenceIds.has(id))
    .slice(0, MAX_MESSAGE_EVIDENCE_IDS);
}

export function injectVerifiedNumbers(
  text: string,
  verifiedNumbers: Record<string, string | number>,
): string {
  return text.replace(
    /\{\{((?:money|count|spec):[\w:-]+)\}\}/g,
    (match, key: string) => {
      if (Object.hasOwn(verifiedNumbers, key)) {
        return String(verifiedNumbers[key]);
      }
      return match;
    },
  );
}

function sanitizeProse(
  text: string,
  verifiedNumbers?: Record<string, string | number>,
): string {
  const injected = verifiedNumbers
    ? injectVerifiedNumbers(text, verifiedNumbers)
    : text;
  return injected.replace(
    /\{\{(?:money|count|spec):[\w:-]+\}\}/g,
    UNVERIFIED_CLAIM_FALLBACK,
  );
}

function gateFitItems(
  items: readonly FitItemBadgeDto[],
  validEvidenceIds: ReadonlySet<string>,
): FitItemBadgeDto[] {
  return items.map((item) => {
    const verifiedIds = filterEvidenceIds(item.evidenceIds, validEvidenceIds);
    return {
      label: verifiedIds.length > 0 ? item.label : UNVERIFIED_CLAIM_FALLBACK,
      evidenceIds: verifiedIds,
    };
  });
}

export function enforceClaim(
  claim: SynthesizedClaimDto,
  validEvidenceIds: ReadonlySet<string>,
): SynthesizedClaimDto {
  const verifiedIds = filterEvidenceIds(claim.evidenceIds, validEvidenceIds);

  if (verifiedIds.length === 0) {
    return {
      text: UNVERIFIED_CLAIM_FALLBACK,
      evidenceIds: [],
      support: 'UNVERIFIED',
      claimKind: claim.claimKind,
    };
  }

  return {
    text: claim.text,
    evidenceIds: verifiedIds,
    support: claim.support === 'PARTIAL' ? 'PARTIAL' : 'SUPPORTED',
    claimKind: claim.claimKind,
  };
}

export function applyReportGate(
  report: ResearchSynthesizerOutputDto,
  validEvidenceIds: ReadonlySet<string>,
  verifiedNumbers?: Record<string, string | number>,
): ResearchSynthesizerOutputDto {
  return {
    verdict: report.verdict,
    ...(report.condition
      ? { condition: enforceClaim(report.condition, validEvidenceIds) }
      : {}),
    sections: report.sections.map((section) => {
      const gatedClaims = section.claims.map((c) =>
        enforceClaim(c, validEvidenceIds),
      );
      const anyVerified = gatedClaims.some((c) => c.support !== 'UNVERIFIED');
      const claims = anyVerified
        ? gatedClaims.filter(
            (c) =>
              c.support !== 'UNVERIFIED' ||
              c.text !== UNVERIFIED_CLAIM_FALLBACK,
          )
        : gatedClaims;
      const hasVerifiedClaim = gatedClaims.length === 0 || anyVerified;
      const body = hasVerifiedClaim
        ? sanitizeProse(section.body, verifiedNumbers)
        : UNVERIFIED_CLAIM_FALLBACK;

      return {
        key: section.key,
        title: section.title,
        body,
        claims,
      };
    }),
    fit: report.fit.map((item) => ({
      ...item,
      passed: gateFitItems(item.passed, validEvidenceIds),
      tradeoffs: gateFitItems(item.tradeoffs, validEvidenceIds),
    })),
    ...(report.needsCheck ? { needsCheck: report.needsCheck } : {}),
    ...(report.followups ? { followups: report.followups } : {}),
  };
}

export function applyFollowUpGate(
  output: FollowUpOutputDto,
  validEvidenceIds: ReadonlySet<string>,
  verifiedNumbers?: Record<string, string | number>,
): FollowUpOutputDto {
  const claims = output.claims.map((c) => enforceClaim(c, validEvidenceIds));
  const verifiedTopIds = filterEvidenceIds(
    output.evidenceIds,
    validEvidenceIds,
  );
  const hasAnyVerified =
    claims.some((c) => c.support !== 'UNVERIFIED') || verifiedTopIds.length > 0;

  return {
    answer: hasAnyVerified
      ? sanitizeProse(output.answer, verifiedNumbers)
      : UNVERIFIED_CLAIM_FALLBACK,
    evidenceIds: verifiedTopIds,
    claims,
  };
}
