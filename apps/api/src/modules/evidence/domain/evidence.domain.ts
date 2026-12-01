import { Injectable } from '@nestjs/common';
import type { ResolvedSpecDto } from '@buywise/dtos/catalog';
import type {
  CreateEvidenceDto,
  EvidenceDto,
  EvidenceQueryDto,
  PaginatedEvidenceDto,
  ProductSpecsQueryDto,
} from '@buywise/dtos/evidence';
import type { ClientSession } from 'mongoose';
import { TransactionService } from '#infra/database/transaction.service.js';
import { AdminAuditLogService } from '#modules/admin/domain/admin-audit-log.service.js';
import { CatalogEntityNotFoundError } from '#modules/catalog/catalog.errors.js';
import { ProductVariantRepository } from '#modules/catalog/repositories/product-variant/product-variant.repository.js';
import { ProductRepository } from '#modules/catalog/repositories/product/product.repository.js';
import { EvidenceNotFoundError } from '#modules/evidence/evidence.errors.js';
import { EvidenceRepository } from '../repositories/evidence/evidence.repository.js';
import { resolveSpecsFromEvidence } from './spec-resolver.js';

@Injectable()
export class EvidenceDomain {
  constructor(
    private readonly evidenceRepo: EvidenceRepository,
    private readonly products: ProductRepository,
    private readonly variants: ProductVariantRepository,
    private readonly auditLog: AdminAuditLogService,
    private readonly tx: TransactionService,
  ) {}

  async recordEvidence(dto: CreateEvidenceDto): Promise<EvidenceDto> {
    return this.tx.withTransaction(async (session) => {
      const { evidence, changed } =
        await this.evidenceRepo.upsertWithSupersession(dto, session);
      if (
        changed &&
        evidence.subject === 'SPECIFICATION' &&
        evidence.productId
      ) {
        await this.recomputeSpecs(
          evidence.productId,
          evidence.variantId,
          session,
        );
      }
      return evidence;
    });
  }

  async retractEvidence(
    id: string,
    reason: string,
    actorUserId: string,
  ): Promise<EvidenceDto> {
    return this.tx.withTransaction(async (session) => {
      const existing = await this.evidenceRepo.findById(id, session);
      if (!existing) {
        throw new EvidenceNotFoundError(id);
      }
      const retracted = await this.evidenceRepo.retractById(id, session);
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
        session,
      );
      if (retracted.subject === 'SPECIFICATION' && retracted.productId) {
        await this.recomputeSpecs(
          retracted.productId,
          retracted.variantId,
          session,
        );
      }
      return retracted;
    });
  }

  async getProductSpecs(
    productId: string,
    query: ProductSpecsQueryDto,
  ): Promise<{ productId: string; specs: ResolvedSpecDto[] }> {
    const product = await this.products.findByIdOrSlug(productId);
    if (!product) {
      throw new CatalogEntityNotFoundError('Product', productId);
    }
    if (query.variantId) {
      const variant = await this.variants.findById(query.variantId);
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
    const product = await this.products.findByIdOrSlug(productId);
    if (!product) {
      throw new CatalogEntityNotFoundError('Product', productId);
    }
    return this.evidenceRepo.listForProduct(product.id, query);
  }

  private async recomputeSpecs(
    productId: string,
    variantId: string | undefined,
    session: ClientSession,
  ): Promise<void> {
    const activeEvidence = await this.evidenceRepo.findActiveSpecsForProduct(
      productId,
      variantId,
      session,
    );
    const resolved = resolveSpecsFromEvidence(activeEvidence);
    if (variantId) {
      await this.variants.updateResolvedSpecs(variantId, resolved, session);
    } else {
      await this.products.updateResolvedSpecs(productId, resolved, session);
    }
  }
}
