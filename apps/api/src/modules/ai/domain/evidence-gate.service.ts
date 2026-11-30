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
  ): ResearchSynthesizerOutputDto {
    const filterIds = (ids: string[]) =>
      ids
        .filter((id) => validEvidenceIds.has(id))
        .slice(0, MAX_MESSAGE_EVIDENCE_IDS);

    return {
      verdict: report.verdict,
      sections: report.sections.map((section) => ({
        key: section.key,
        title: section.title,
        body: section.body,
        claims: section.claims.map((c) =>
          this.enforceClaim(c, validEvidenceIds),
        ),
      })),
      fit: report.fit.map((item) => ({
        ...item,
        passed: item.passed.map((p) => ({
          ...p,
          evidenceIds: filterIds(p.evidenceIds),
        })),
        tradeoffs: item.tradeoffs.map((t) => ({
          ...t,
          evidenceIds: filterIds(t.evidenceIds),
        })),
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
    const verifiedTopIds = output.evidenceIds
      .filter((id) => validEvidenceIds.has(id))
      .slice(0, MAX_MESSAGE_EVIDENCE_IDS);
    const hasAnyVerified =
      claims.some((c) => c.support !== 'UNVERIFIED') ||
      verifiedTopIds.length > 0;

    return {
      answer: hasAnyVerified ? output.answer : UNVERIFIED_CLAIM_FALLBACK,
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
}
