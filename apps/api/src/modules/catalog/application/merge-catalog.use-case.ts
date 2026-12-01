import { Injectable } from '@nestjs/common';
import type { ProductDto, ProductVariantDto } from '@buywise/dtos/catalog';
import { TransactionService } from '#infra/database/transaction.service.js';
import { AdminAuditLogService } from '#modules/admin/application/admin-audit-log.service.js';
import {
  CatalogEntityNotFoundError,
  CatalogMergeError,
} from '../domain/catalog.errors.js';
import { ProductIdentifierRepository } from '../repositories/product-identifier/product-identifier.repository.js';
import { ProductVariantRepository } from '../repositories/product-variant/product-variant.repository.js';
import { ProductRepository } from '../repositories/product/product.repository.js';

@Injectable()
export class MergeCatalogUseCase {
  constructor(
    private readonly transactions: TransactionService,
    private readonly auditLogs: AdminAuditLogService,
    private readonly products: ProductRepository,
    private readonly variants: ProductVariantRepository,
    private readonly identifiers: ProductIdentifierRepository,
  ) {}

  mergeProducts(
    sourceId: string,
    intoId: string,
    actorUserId: string,
  ): Promise<ProductDto> {
    if (sourceId === intoId) {
      throw new CatalogMergeError('Cannot merge a product into itself');
    }

    return this.transactions.withTransaction(async (tx) => {
      const source = await this.products.findById(sourceId, tx);
      if (!source) {
        throw new CatalogEntityNotFoundError('Product', sourceId);
      }
      const target = await this.products.findById(intoId, tx);
      if (!target) {
        throw new CatalogEntityNotFoundError('Product', intoId);
      }
      if (source.status === 'MERGED' || target.status === 'MERGED') {
        throw new CatalogMergeError(
          'Source and target products must not already be merged',
        );
      }

      const [sourceVariants, targetVariants] = await Promise.all([
        this.variants.findByProduct(sourceId, tx),
        this.variants.findByProduct(intoId, tx),
      ]);
      const targetByKey = new Map(
        targetVariants.map((v) => [v.variantKey, v.id]),
      );

      let variantsMoved = 0;
      let variantsMerged = 0;
      for (const sv of sourceVariants) {
        const collidingTargetId = targetByKey.get(sv.variantKey);
        if (collidingTargetId) {
          await this.identifiers.repointVariant(sv.id, collidingTargetId, tx);
          await this.variants.setMerged(sv.id, collidingTargetId, tx);
          variantsMerged += 1;
        } else {
          await this.variants.repointSingleToProduct(sv.id, intoId, tx);
          variantsMoved += 1;
        }
      }

      const identifiersMoved = await this.identifiers.repointProduct(
        sourceId,
        intoId,
        tx,
      );
      if (variantsMoved > 0) {
        await this.products.incrementVariantCount(intoId, variantsMoved, tx);
      }

      await this.products.setMerged(sourceId, intoId, tx);

      await this.auditLogs.record(
        {
          actorUserId,
          action: 'PRODUCT_MERGE',
          targetType: 'PRODUCT',
          targetId: intoId,
          summary: `Merged product ${source.slug} into ${target.slug}`,
          before: { sourceId, sourceSlug: source.slug },
          after: {
            intoId,
            targetSlug: target.slug,
            variantsMoved,
            variantsMerged,
            identifiersMoved,
          },
        },
        tx,
      );

      return target;
    });
  }

  mergeVariants(
    sourceId: string,
    intoId: string,
    actorUserId: string,
  ): Promise<ProductVariantDto> {
    if (sourceId === intoId) {
      throw new CatalogMergeError('Cannot merge a variant into itself');
    }

    return this.transactions.withTransaction(async (tx) => {
      const source = await this.variants.findById(sourceId, tx);
      if (!source) {
        throw new CatalogEntityNotFoundError('ProductVariant', sourceId);
      }
      const target = await this.variants.findById(intoId, tx);
      if (!target) {
        throw new CatalogEntityNotFoundError('ProductVariant', intoId);
      }
      if (source.productId !== target.productId) {
        throw new CatalogMergeError(
          'Cannot merge variants belonging to different products',
        );
      }
      if (source.status === 'MERGED' || target.status === 'MERGED') {
        throw new CatalogMergeError(
          'Source and target variants must not already be merged',
        );
      }

      const identifiersMoved = await this.identifiers.repointVariant(
        sourceId,
        intoId,
        tx,
      );
      await this.variants.setMerged(sourceId, intoId, tx);
      await this.products.incrementVariantCount(source.productId, -1, tx);

      await this.auditLogs.record(
        {
          actorUserId,
          action: 'VARIANT_MERGE',
          targetType: 'VARIANT',
          targetId: intoId,
          summary: `Merged variant ${source.variantKey} into ${target.variantKey}`,
          before: { sourceId, variantKey: source.variantKey },
          after: {
            intoId,
            variantKey: target.variantKey,
            identifiersMoved,
          },
        },
        tx,
      );

      return target;
    });
  }
}
