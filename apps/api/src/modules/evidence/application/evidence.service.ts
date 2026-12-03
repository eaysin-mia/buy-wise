import { Injectable } from '@nestjs/common';
import type { ResolvedSpecDto } from '@buywise/dtos/catalog';
import type {
  CreateEvidenceDto,
  EvidenceDto,
  EvidenceQueryDto,
  PaginatedEvidenceDto,
  ProductSpecsQueryDto,
} from '@buywise/dtos/evidence';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { AdminAuditLogService } from '#modules/admin/application/admin-audit-log.service.js';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { CatalogEntityNotFoundError } from '#modules/catalog/domain/catalog.errors.js';
import { EvidenceNotFoundError } from '../domain/evidence.errors.js';
import { resolveSpecsFromEvidence } from '../domain/spec-resolver.js';
import { EvidenceRepository } from '../repositories/evidence/evidence.repository.js';

@Injectable()
export class EvidenceService {
  constructor(
    private readonly evidenceRepo: EvidenceRepository,
    private readonly catalog: CatalogService,
    private readonly auditLog: AdminAuditLogService,
    private readonly tx: TransactionService,
  ) {}

  async recordEvidence(
    dto: CreateEvidenceDto,
    callerTx?: TransactionContext,
  ): Promise<EvidenceDto> {
    const run = async (tx: TransactionContext): Promise<EvidenceDto> => {
      const { evidence, changed } =
        await this.evidenceRepo.upsertWithSupersession(dto, tx);
      if (
        changed &&
        evidence.subject === 'SPECIFICATION' &&
        evidence.productId
      ) {
        await this.recomputeSpecs(evidence.productId, evidence.variantId, tx);
      }
      return evidence;
    };

    return callerTx ? run(callerTx) : this.tx.withTransaction(run);
  }

  async recordSpecEvidenceBatch(
    items: readonly CreateEvidenceDto[],
    callerTx?: TransactionContext,
  ): Promise<EvidenceDto[]> {
    if (items.length === 0) {
      return [];
    }

    const run = async (tx: TransactionContext): Promise<EvidenceDto[]> => {
      const results: EvidenceDto[] = [];
      const affectedTargets = new Map<
        string,
        { productId: string; variantId?: string }
      >();

      for (const item of items) {
        const { evidence, changed } =
          await this.evidenceRepo.upsertWithSupersession(item, tx);
        results.push(evidence);

        if (
          changed &&
          evidence.subject === 'SPECIFICATION' &&
          evidence.productId
        ) {
          const targetKey = `${evidence.productId}:${evidence.variantId ?? 'root'}`;
          affectedTargets.set(targetKey, {
            productId: evidence.productId,
            variantId: evidence.variantId,
          });
        }
      }

      for (const target of affectedTargets.values()) {
        await this.recomputeSpecs(target.productId, target.variantId, tx);
      }

      return results;
    };

    return callerTx ? run(callerTx) : this.tx.withTransaction(run);
  }

  async retractEvidence(
    id: string,
    reason: string,
    actorUserId: string,
  ): Promise<EvidenceDto> {
    return this.tx.withTransaction(async (tx) => {
      const existing = await this.evidenceRepo.findById(id, tx);
      if (!existing) {
        throw new EvidenceNotFoundError(id);
      }
      const retracted = await this.evidenceRepo.retractById(id, tx);
      if (!retracted) {
        throw new EvidenceNotFoundError(id);
      }
      await this.auditLog.record(
        {
          actorUserId,
          action: 'EVIDENCE_RETRACT',
          targetType: 'EVIDENCE',
          targetId: retracted.id,
          summary: `Retracted evidence: ${reason}`,
          before: { status: existing.status },
          after: { status: retracted.status },
        },
        tx,
      );
      if (retracted.subject === 'SPECIFICATION' && retracted.productId) {
        await this.recomputeSpecs(retracted.productId, retracted.variantId, tx);
      }
      return retracted;
    });
  }

  async getProductSpecs(
    productId: string,
    query: ProductSpecsQueryDto,
  ): Promise<{ productId: string; specs: ResolvedSpecDto[] }> {
    const product = await this.catalog.getProductEntity(productId);
    if (query.variantId) {
      const variant = await this.catalog.findVariantById(query.variantId);
      if (!variant || variant.productId !== product.id) {
        throw new CatalogEntityNotFoundError('ProductVariant', query.variantId);
      }
      const merged = new Map<string, ResolvedSpecDto>();
      for (const spec of product.specs) merged.set(spec.key, spec);
      for (const override of variant.specOverrides) {
        merged.set(override.key, override);
      }
      return { productId: product.id, specs: [...merged.values()] };
    }
    return { productId: product.id, specs: product.specs };
  }

  async listProductEvidence(
    productId: string,
    query: EvidenceQueryDto,
  ): Promise<PaginatedEvidenceDto> {
    const product = await this.catalog.getProductEntity(productId);
    return this.evidenceRepo.listForProduct(product.id, query);
  }

  findEvidenceByIds(ids: readonly string[]): Promise<EvidenceDto[]> {
    return this.evidenceRepo.findByIds(ids);
  }

  private async recomputeSpecs(
    productId: string,
    variantId: string | undefined,
    tx: TransactionContext,
  ): Promise<void> {
    const activeEvidence = await this.evidenceRepo.findActiveSpecsForProduct(
      productId,
      variantId,
      tx,
    );
    const resolved = resolveSpecsFromEvidence(activeEvidence);
    if (variantId) {
      await this.catalog.updateVariantResolvedSpecs(variantId, resolved, tx);
    } else {
      await this.catalog.updateProductResolvedSpecs(productId, resolved, tx);
    }
  }
}
