import { Injectable } from '@nestjs/common';
import type {
  FollowUpOutputDto,
  ResearchSynthesizerOutputDto,
  SynthesizedClaimDto,
} from '@buywise/dtos/ai';

export const UNVERIFIED_CLAIM_FALLBACK = 'Information not verified';
export const MAX_MESSAGE_EVIDENCE_IDS = 20;

@Injectable()
export class EvidenceGateService {
  enforceClaim(
    claim: SynthesizedClaimDto,
    validEvidenceIds: ReadonlySet<string>,
  ): SynthesizedClaimDto {
    const verifiedIds = claim.evidenceIds
      .filter((id) => validEvidenceIds.has(id))
      .slice(0, MAX_MESSAGE_EVIDENCE_IDS);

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

  applyReportGate(
    report: ResearchSynthesizerOutputDto,
    validEvidenceIds: ReadonlySet<string>,
    verifiedNumbers?: Record<string, string | number>,
  ): ResearchSynthesizerOutputDto {
    const filterIds = (ids: string[]) =>
      ids
        .filter((id) => validEvidenceIds.has(id))
        .slice(0, MAX_MESSAGE_EVIDENCE_IDS);

    const gateFitItems = <T extends { label: string; evidenceIds: string[] }>(
      items: T[],
    ): T[] =>
      items.map((item) => {
        const verifiedIds = filterIds(item.evidenceIds);
        return {
          ...item,
          label:
            verifiedIds.length > 0 ? item.label : UNVERIFIED_CLAIM_FALLBACK,
          evidenceIds: verifiedIds,
        };
      });

    return {
      verdict: report.verdict,
      sections: report.sections.map((section) => {
        const claims = section.claims.map((c) =>
          this.enforceClaim(c, validEvidenceIds),
        );
        const hasVerifiedClaim =
          claims.length === 0 || claims.some((c) => c.support !== 'UNVERIFIED');
        const body = hasVerifiedClaim
          ? this.sanitizeProse(section.body, verifiedNumbers)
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
        passed: gateFitItems(item.passed),
        tradeoffs: gateFitItems(item.tradeoffs),
      })),
    };
  }

  applyFollowUpGate(
    output: FollowUpOutputDto,
    validEvidenceIds: ReadonlySet<string>,
    verifiedNumbers?: Record<string, string | number>,
  ): FollowUpOutputDto {
    const claims = output.claims.map((c) =>
      this.enforceClaim(c, validEvidenceIds),
    );
    const verifiedTopIds = output.evidenceIds
      .filter((id) => validEvidenceIds.has(id))
      .slice(0, MAX_MESSAGE_EVIDENCE_IDS);
    const hasAnyVerified =
      claims.some((c) => c.support !== 'UNVERIFIED') ||
      verifiedTopIds.length > 0;

    return {
      answer: hasAnyVerified
        ? this.sanitizeProse(output.answer, verifiedNumbers)
        : UNVERIFIED_CLAIM_FALLBACK,
      evidenceIds: verifiedTopIds,
      claims,
    };
  }

  injectVerifiedNumbers(
    text: string,
    verifiedNumbers: Record<string, string | number>,
  ): string {
    return text.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
      if (Object.hasOwn(verifiedNumbers, key)) {
        return String(verifiedNumbers[key]);
      }
      return match;
    });
  }

  private sanitizeProse(
    text: string,
    verifiedNumbers?: Record<string, string | number>,
  ): string {
    const injected = verifiedNumbers
      ? this.injectVerifiedNumbers(text, verifiedNumbers)
      : text;
    return injected.replace(/\{\{\w+\}\}/g, UNVERIFIED_CLAIM_FALLBACK);
  }
}
