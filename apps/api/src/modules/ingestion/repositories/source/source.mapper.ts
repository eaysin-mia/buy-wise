import type { SourceDto } from '@buywise/dtos/sources';
import type { MappableDocument } from '#infra/database/lean-document.js';
import type { SourceDocument } from './source.schema.js';

export function mapSourceToDto(
  doc: MappableDocument<SourceDocument>,
): SourceDto {
  return {
    id: doc._id.toHexString(),
    key: doc.key,
    name: doc.name,
    type: doc.type,
    domain: doc.domain,
    baseUrl: doc.baseUrl,
    countries: doc.countries ?? [],
    ingestion: doc.ingestion,
    adapterKey: doc.adapterKey,
    capabilities: doc.capabilities ?? [],
    trust: doc.trust ?? {},
    policy: {
      respectsRobotsTxt: doc.policy?.respectsRobotsTxt ?? true,
      rateLimitPerMinute: doc.policy?.rateLimitPerMinute ?? 30,
      ...(doc.policy?.termsUrl ? { termsUrl: doc.policy.termsUrl } : {}),
      storeFullText: doc.policy?.storeFullText ?? false,
      maxExcerptChars: doc.policy?.maxExcerptChars ?? 500,
      imageRights: doc.policy?.imageRights ?? 'LINK_ONLY',
    },
    affiliate: {
      enabled: doc.affiliate?.enabled ?? false,
      ...(doc.affiliate?.programId
        ? { programId: doc.affiliate.programId }
        : {}),
      ...(doc.affiliate?.linkTemplate
        ? { linkTemplate: doc.affiliate.linkTemplate }
        : {}),
      ...(doc.affiliate?.disclosureText
        ? { disclosureText: doc.affiliate.disclosureText }
        : {}),
    },
    monetization: doc.monetization ?? 'UNKNOWN',
    health: {
      consecutiveFailures: doc.health?.consecutiveFailures ?? 0,
      ...(doc.health?.lastSuccessAt
        ? { lastSuccessAt: doc.health.lastSuccessAt.toISOString() }
        : {}),
      ...(doc.health?.lastFailureAt
        ? { lastFailureAt: doc.health.lastFailureAt.toISOString() }
        : {}),
      ...(doc.health?.lastError ? { lastError: doc.health.lastError } : {}),
    },
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
