import { Injectable } from '@nestjs/common';
import type {
  FollowUpOutputDto,
  ResearchSynthesizerOutputDto,
  SynthesizedClaimDto,
} from '@buywise/dtos/ai';

export const UNVERIFIED_CLAIM_FALLBACK = 'Information not verified';

@Injectable()
export class EvidenceGateService {
  enforceClaim(
    claim: SynthesizedClaimDto,
    validEvidenceIds: ReadonlySet<string>,
  ): SynthesizedClaimDto {
    const verifiedIds = claim.evidenceIds.filter((id) =>
      validEvidenceIds.has(id),
    );
    if (verifiedIds.length === 0) {
      return {
        text: UNVERIFIED_CLAIM_FALLBACK,
        evidenceIds: [],
        support: 'UNVERIFIED',
      };
    }

    return {
      text: claim.text,
      evidenceIds: verifiedIds,
      support: 'VERIFIED',
    };
  }

  applyReportGate(
    report: ResearchSynthesizerOutputDto,
    validEvidenceIds: ReadonlySet<string>,
  ): ResearchSynthesizerOutputDto {
    return {
      verdict: report.verdict,
      summary: report.summary,
      fitFor: report.fitFor.map((c) => this.enforceClaim(c, validEvidenceIds)),
      avoidIf: report.avoidIf.map((c) =>
        this.enforceClaim(c, validEvidenceIds),
      ),
      tradeOffs: report.tradeOffs.map((c) =>
        this.enforceClaim(c, validEvidenceIds),
      ),
      sections: report.sections.map((section) => ({
        title: section.title,
        claims: section.claims.map((c) =>
          this.enforceClaim(c, validEvidenceIds),
        ),
      })),
    };
  }

  applyFollowUpGate(
    output: FollowUpOutputDto,
    validEvidenceIds: ReadonlySet<string>,
  ): FollowUpOutputDto {
    const claims = output.claims.map((c) =>
      this.enforceClaim(c, validEvidenceIds),
    );
    const hasAnyVerified = claims.some((c) => c.support === 'VERIFIED');

    return {
      answer: hasAnyVerified ? output.answer : UNVERIFIED_CLAIM_FALLBACK,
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
}
