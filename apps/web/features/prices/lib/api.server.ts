import {
  type PriceHistoryQueryDto,
  type PriceHistoryResponseDto,
  PriceHistoryResponseSchema,
  type PriceSummaryQueryDto,
  type VariantPriceSummaryDto,
} from "@buywise/dtos/prices"

import {
  buildPriceHistoryPath,
  buildPriceSummaryPath,
  NullablePriceSummarySchema,
} from "@/features/prices/lib/api"
import { apiServer } from "@/lib/api-server"

export function getPriceSummaryServer(
  productId: string,
  query?: Partial<PriceSummaryQueryDto>
): Promise<VariantPriceSummaryDto | null> {
  return apiServer(buildPriceSummaryPath(productId, query), {
    schema: NullablePriceSummarySchema,
  })
}

export function getPriceHistoryServer(
  productId: string,
  query?: Partial<PriceHistoryQueryDto>
): Promise<PriceHistoryResponseDto> {
  return apiServer(buildPriceHistoryPath(productId, query), {
    schema: PriceHistoryResponseSchema,
  })
}
