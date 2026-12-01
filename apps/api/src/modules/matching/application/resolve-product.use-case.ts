import { Injectable } from '@nestjs/common';
import type {
  ResolveProductDto,
  ResolveProductResponseDto,
} from '@buywise/dtos/catalog';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { IngestUrlUseCase } from './ingest-url.use-case.js';

@Injectable()
export class ResolveProductUseCase {
  constructor(
    private readonly ingestUrlUseCase: IngestUrlUseCase,
    private readonly catalog: CatalogService,
  ) {}

  async resolveProduct(
    dto: ResolveProductDto,
  ): Promise<ResolveProductResponseDto> {
    if (dto.inputType === 'URL') {
      const ingested = await this.ingestUrlUseCase.ingestUrl({
        url: dto.input,
        country: dto.country,
        currency: dto.currency,
        trigger: 'USER_RESEARCH',
      });
      return {
        status: ingested.decision?.productId ? 'MATCHED' : 'UNMATCHED',
        ...(ingested.decision?.productId
          ? { productId: ingested.decision.productId }
          : {}),
        ...(ingested.decision?.variantId
          ? { variantId: ingested.decision.variantId }
          : {}),
        ...(ingested.listingId ? { listingId: ingested.listingId } : {}),
        candidates: ingested.decision?.candidateVariantIds ?? [],
      };
    }

    const candidates = await this.catalog.searchActiveProducts(dto.input, 10);
    if (candidates.length === 1 && candidates[0]) {
      return {
        status: 'MATCHED',
        productId: candidates[0].id,
        variantId: candidates[0].defaultVariantId,
        candidates: [candidates[0].id],
      };
    }
    return {
      status: 'UNMATCHED',
      candidates: candidates.map((p) => p.id),
    };
  }
}
