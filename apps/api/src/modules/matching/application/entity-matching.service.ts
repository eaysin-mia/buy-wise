import { Injectable } from '@nestjs/common';
import type { MatchMethod } from '@buywise/dtos';
import type {
  BrandDto,
  ProductDto,
  ProductVariantDto,
} from '@buywise/dtos/catalog';
import type {
  EntityMatchDecisionDto,
  MatchCandidateInputDto,
} from '@buywise/dtos/matching';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import {
  normalizeIdentifierValue,
  normalizeName,
  resolveIdentifierScopeKey,
} from '#modules/catalog/domain/catalog.normalizers.js';
import { buildMatchDecision } from '../domain/matching.rules.js';

@Injectable()
export class EntityMatchingService {
  constructor(private readonly catalog: CatalogService) {}

  async matchCandidate(
    candidate: MatchCandidateInputDto,
  ): Promise<EntityMatchDecisionDto> {
    const brandPage = await this.catalog.listBrands({ limit: 200 });
    const knownBrands: BrandDto[] = brandPage.items;
    const knownBrandNames = knownBrands.map((b) => b.name);

    let matchedProduct: ProductDto | undefined;
    let preferredVariantId: string | undefined;
    let method: MatchMethod = 'TITLE_SIMILARITY';
    let identifierCollision = false;

    const matchedBrand = candidate.brandName
      ? knownBrands.find(
          (b) =>
            normalizeName(b.name) === normalizeName(candidate.brandName ?? ''),
        )
      : undefined;

    for (const ident of candidate.identifiers) {
      const normalizedValue = normalizeIdentifierValue(ident.type, ident.value);
      const scopeKey = resolveIdentifierScopeKey(
        ident.type,
        matchedBrand?.id ?? 'UNKNOWN',
        candidate.sourceId,
      );
      const found = await this.catalog.findIdentifierByScopedValue(
        ident.type,
        normalizedValue,
        scopeKey,
      );
      if (found) {
        const prod = await this.catalog.findProductById(found.productId);
        if (prod && prod.status !== 'MERGED') {
          if (matchedProduct && matchedProduct.id !== prod.id) {
            identifierCollision = true;
          } else {
            matchedProduct = prod;
            preferredVariantId = found.variantId;
            method =
              ident.type === 'MODEL_NUMBER'
                ? 'MODEL_NUMBER'
                : 'IDENTIFIER_EXACT';
          }
        }
      }
    }

    if (!matchedProduct) {
      const query = candidate.modelNumber ?? candidate.title;
      const searchHits = await this.catalog.searchActiveProducts(query, 5);
      if (searchHits.length > 0) {
        matchedProduct = searchHits[0];
        method = candidate.modelNumber ? 'MODEL_NUMBER' : 'TITLE_SIMILARITY';
      }
    }

    const variants: ProductVariantDto[] = matchedProduct
      ? await this.catalog.findVariantsByProduct(matchedProduct.id)
      : [];
    const expectedBrand = matchedProduct
      ? knownBrands.find((b) => b.id === matchedProduct.brandId)
      : undefined;

    return buildMatchDecision({
      candidate,
      matchedProduct,
      expectedBrandName: expectedBrand?.name,
      knownBrandNames,
      variants,
      preferredVariantId,
      method,
      identifierCollision,
    });
  }
}
