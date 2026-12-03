import { Injectable } from '@nestjs/common';
import type {
  CompareQueryDto,
  CompareResponseDto,
  CompareVariantItemDto,
  ProductDto,
  ProductVariantDto,
  SpecDefinitionDto,
} from '@buywise/dtos/catalog';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { EvidenceService } from '#modules/evidence/application/evidence.service.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import { CompareVariantNotFoundError } from '../domain/compare.errors.js';
import { buildComparisonRows } from '../domain/compare.rules.js';

@Injectable()
export class CompareService {
  constructor(
    private readonly catalog: CatalogService,
    private readonly evidence: EvidenceService,
    private readonly prices: PricesService,
  ) {}

  async compareVariants(query: CompareQueryDto): Promise<CompareResponseDto> {
    const uniqueIds = [...new Set(query.variantIds)].slice(0, 3);
    const resolvedItems: CompareVariantItemDto[] = [];
    const seenResolvedVariantIds = new Set<string>();
    const allSpecDefs: SpecDefinitionDto[] = [];

    for (const rawVariantId of uniqueIds) {
      const { product, variant } =
        await this.resolveVariantAndProduct(rawVariantId);
      if (seenResolvedVariantIds.has(variant.id)) {
        continue;
      }
      seenResolvedVariantIds.add(variant.id);

      const [brand, category, specDefs, specsResult, priceSummary] =
        await Promise.all([
          this.catalog.findBrandById(product.brandId),
          this.catalog.findCategoryById(product.categoryId),
          this.catalog.listSpecDefinitions(product.categoryId),
          this.evidence.getProductSpecs(product.id, { variantId: variant.id }),
          this.prices.findVariantPriceSummary({
            variantId: variant.id,
            country: query.country,
            currency: query.currency,
            condition: 'NEW',
          }),
        ]);

      allSpecDefs.push(...specDefs);
      resolvedItems.push({
        product,
        variant,
        brand,
        category,
        specs: specsResult.specs,
        priceSummary,
      });
    }

    const specRows = buildComparisonRows({
      items: resolvedItems,
      specDefinitions: allSpecDefs,
    });

    return {
      country: query.country,
      currency: query.currency,
      items: resolvedItems,
      specRows,
    };
  }

  private async resolveVariantAndProduct(variantId: string): Promise<{
    readonly product: ProductDto;
    readonly variant: ProductVariantDto;
  }> {
    let variant = await this.catalog.findVariantById(variantId);
    if (!variant) {
      throw new CompareVariantNotFoundError(variantId);
    }

    let hops = 0;
    while (variant.status === 'MERGED' && variant.mergedIntoId && hops < 5) {
      const nextVariant = await this.catalog.findVariantById(
        variant.mergedIntoId,
      );
      if (!nextVariant) {
        break;
      }
      variant = nextVariant;
      hops += 1;
    }

    let product = await this.catalog.getProductEntity(variant.productId);
    let productHops = 0;
    while (
      product.status === 'MERGED' &&
      product.mergedIntoId &&
      productHops < 5
    ) {
      product = await this.catalog.getProductEntity(product.mergedIntoId);
      productHops += 1;
    }

    if (variant.productId !== product.id && product.defaultVariantId) {
      const targetDefault = await this.catalog.findVariantById(
        product.defaultVariantId,
      );
      if (targetDefault) {
        variant = targetDefault;
      }
    }

    return { product, variant };
  }
}
