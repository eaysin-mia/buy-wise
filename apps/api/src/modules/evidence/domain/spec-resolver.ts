import type { SpecResolutionStatus } from '@buywise/dtos';
import type { ResolvedSpecDto, SpecValueDto } from '@buywise/dtos/catalog';
import type { EvidenceDto, EvidenceValueDto } from '@buywise/dtos/evidence';

const NUMERIC_TOLERANCE_RATIO = 0.005;

interface CredibleSpecEvidence {
  evidence: EvidenceDto;
  value: EvidenceValueDto;
}

function toSpecValue(val: EvidenceValueDto): SpecValueDto {
  const numberVal = val.normalizedNumber ?? val.number;
  const unitVal = val.normalizedUnit ?? val.unit;
  return {
    ...(numberVal !== undefined ? { valueNumber: numberVal } : {}),
    ...(val.text !== undefined ? { valueText: val.text } : {}),
    ...(val.bool !== undefined ? { valueBool: val.bool } : {}),
    ...(unitVal !== undefined ? { unit: unitVal } : {}),
  };
}

function buildResolvedSpec(
  key: string,
  primary: EvidenceValueDto,
  status: SpecResolutionStatus,
  evidenceIds: string[],
  resolvedAtIso: string,
  extra?: { claimed?: SpecValueDto; measured?: SpecValueDto },
): ResolvedSpecDto {
  return {
    key,
    valueType: primary.type,
    ...toSpecValue(primary),
    ...(primary.min !== undefined ? { valueMin: primary.min } : {}),
    ...(primary.max !== undefined ? { valueMax: primary.max } : {}),
    display: primary.rawText,
    status,
    ...(extra?.claimed ? { claimed: extra.claimed } : {}),
    ...(extra?.measured ? { measured: extra.measured } : {}),
    evidenceIds: evidenceIds.slice(0, 10),
    resolvedAt: resolvedAtIso,
  };
}

function valuesAgree(a: EvidenceValueDto, b: EvidenceValueDto): boolean {
  if (a.type !== b.type) {
    return false;
  }
  const numA = a.normalizedNumber ?? a.number;
  const numB = b.normalizedNumber ?? b.number;
  if (numA !== undefined && numB !== undefined) {
    if (numA === 0 && numB === 0) return true;
    const denom = Math.max(Math.abs(numA), Math.abs(numB), 1);
    return Math.abs(numA - numB) / denom <= NUMERIC_TOLERANCE_RATIO;
  }
  if (a.bool !== undefined && b.bool !== undefined) {
    return a.bool === b.bool;
  }
  if (a.text !== undefined && b.text !== undefined) {
    return a.text.trim().toLowerCase() === b.text.trim().toLowerCase();
  }
  return a.rawText.trim().toLowerCase() === b.rawText.trim().toLowerCase();
}

export function resolveSpecsFromEvidence(
  evidenceList: EvidenceDto[],
  resolvedAtIso = new Date().toISOString(),
): ResolvedSpecDto[] {
  const byKey = new Map<string, CredibleSpecEvidence[]>();
  for (const item of evidenceList) {
    if (
      item.subject !== 'SPECIFICATION' ||
      item.status !== 'ACTIVE' ||
      !item.subjectKey ||
      !item.value
    ) {
      continue;
    }
    const list = byKey.get(item.subjectKey) ?? [];
    list.push({ evidence: item, value: item.value });
    byKey.set(item.subjectKey, list);
  }

  const resolved: ResolvedSpecDto[] = [];

  for (const [key, items] of byKey.entries()) {
    const credible = items.filter(
      ({ evidence }) =>
        evidence.claimKind === 'SOURCE_CLAIM' ||
        evidence.claimKind === 'INDEPENDENT_MEASUREMENT',
    );
    const weakOnly = items.filter(
      ({ evidence }) =>
        evidence.claimKind === 'AI_DERIVED' ||
        evidence.claimKind === 'USER_OPINION' ||
        evidence.claimKind === 'COMMUNITY_OPINION',
    );

    if (credible.length === 0) {
      const top = [...weakOnly].sort(
        (a, b) => b.evidence.confidence - a.evidence.confidence,
      )[0];
      if (!top) continue;
      resolved.push(
        buildResolvedSpec(
          key,
          top.value,
          'UNVERIFIED',
          weakOnly.map((w) => w.evidence.id),
          resolvedAtIso,
        ),
      );
      continue;
    }

    const clusters: CredibleSpecEvidence[][] = [];
    for (const entry of credible) {
      const match = clusters.find((cluster) => {
        const rep = cluster[0];
        return rep ? valuesAgree(rep.value, entry.value) : false;
      });
      if (match) {
        match.push(entry);
      } else {
        clusters.push([entry]);
      }
    }

    if (clusters.length > 1) {
      const measured = credible.find(
        (c) => c.evidence.claimKind === 'INDEPENDENT_MEASUREMENT',
      );
      const claimed = credible.find(
        (c) => c.evidence.claimKind === 'SOURCE_CLAIM',
      );
      const primary = measured ?? claimed ?? credible[0];
      if (!primary) continue;

      resolved.push(
        buildResolvedSpec(
          key,
          primary.value,
          'CONFLICTING',
          credible.map((c) => c.evidence.id),
          resolvedAtIso,
          {
            ...(claimed ? { claimed: toSpecValue(claimed.value) } : {}),
            ...(measured ? { measured: toSpecValue(measured.value) } : {}),
          },
        ),
      );
      continue;
    }

    const primaryCluster = clusters[0];
    if (!primaryCluster) continue;

    const distinctSources = new Set(credible.map((c) => c.evidence.sourceId));
    const hasMeasurement = credible.some(
      (c) => c.evidence.claimKind === 'INDEPENDENT_MEASUREMENT',
    );
    const hasManufacturerClaim = credible.some(
      (c) =>
        c.evidence.claimKind === 'SOURCE_CLAIM' &&
        c.evidence.sourceType === 'MANUFACTURER',
    );

    const status: SpecResolutionStatus =
      distinctSources.size >= 2 || (hasMeasurement && hasManufacturerClaim)
        ? 'VERIFIED'
        : 'SINGLE_SOURCE';

    const best = [...primaryCluster].sort((a, b) => {
      if (a.evidence.claimKind !== b.evidence.claimKind) {
        return a.evidence.claimKind === 'INDEPENDENT_MEASUREMENT' ? -1 : 1;
      }
      return b.evidence.confidence - a.evidence.confidence;
    })[0];
    if (!best) continue;

    resolved.push(
      buildResolvedSpec(
        key,
        best.value,
        status,
        primaryCluster.map((c) => c.evidence.id),
        resolvedAtIso,
      ),
    );
  }

  return resolved;
}
