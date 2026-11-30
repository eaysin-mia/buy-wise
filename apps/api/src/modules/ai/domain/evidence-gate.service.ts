import { Injectable } from '@nestjs/common';
import type {
  FitItemBadgeDto,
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
    const verifiedIds = this.filterEvidenceIds(
      claim.evidenceIds,
      validEvidenceIds,
    );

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
        passed: this.gateFitItems(item.passed, validEvidenceIds),
        tradeoffs: this.gateFitItems(item.tradeoffs, validEvidenceIds),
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
    const verifiedTopIds = this.filterEvidenceIds(
      output.evidenceIds,
      validEvidenceIds,
    );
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

  private filterEvidenceIds(
    ids: readonly string[],
    validEvidenceIds: ReadonlySet<string>,
  ): string[] {
    return ids
      .filter((id) => validEvidenceIds.has(id))
      .slice(0, MAX_MESSAGE_EVIDENCE_IDS);
  }

  private gateFitItems(
    items: readonly FitItemBadgeDto[],
    validEvidenceIds: ReadonlySet<string>,
  ): FitItemBadgeDto[] {
    return items.map((item) => {
      const verifiedIds = this.filterEvidenceIds(
        item.evidenceIds,
        validEvidenceIds,
      );
      return {
        label: verifiedIds.length > 0 ? item.label : UNVERIFIED_CLAIM_FALLBACK,
        evidenceIds: verifiedIds,
      };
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
