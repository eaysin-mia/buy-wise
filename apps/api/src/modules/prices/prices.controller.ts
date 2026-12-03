import { Controller, Get, Param, Query } from '@nestjs/common';
import { ObjectIdStringSchema, SlugSchema } from '@buywise/dtos';
import {
  PriceHistoryQuerySchema,
  type PriceHistoryQueryDto,
  type PriceHistoryResponseDto,
  PriceSummaryQuerySchema,
  type PriceSummaryQueryDto,
  type VariantPriceSummaryDto,
} from '@buywise/dtos/prices';
import { z } from 'zod';
import { OptionalAuth } from '#infra/auth/auth.decorators.js';
import { PricesService } from './application/prices.service.js';

const IdOrSlugSchema = z.union([ObjectIdStringSchema, SlugSchema]);

@Controller('v1/products/:id')
export class PricesController {
  constructor(private readonly pricesService: PricesService) {}

  @Get('price-summary')
  @OptionalAuth()
  getPriceSummary(
    @Param('id', { schema: IdOrSlugSchema }) productId: string,
    @Query({ schema: PriceSummaryQuerySchema }) query: PriceSummaryQueryDto,
  ): Promise<VariantPriceSummaryDto | null> {
    return this.pricesService.getPriceSummary(productId, query);
  }

  @Get('price-history')
  @OptionalAuth()
  getPriceHistory(
    @Param('id', { schema: IdOrSlugSchema }) productId: string,
    @Query({ schema: PriceHistoryQuerySchema }) query: PriceHistoryQueryDto,
  ): Promise<PriceHistoryResponseDto> {
    return this.pricesService.getPriceHistory(productId, query);
  }
}
