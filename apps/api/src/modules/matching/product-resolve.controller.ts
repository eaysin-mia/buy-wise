import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { ObjectIdStringSchema, SlugSchema } from '@buywise/dtos';
import {
  type ProductRefreshResponseDto,
  ResolveProductSchema,
  type ResolveProductDto,
  type ResolveProductResponseDto,
} from '@buywise/dtos/catalog';
import { z } from 'zod';
import { RateLimit } from '#infra/rate-limit/rate-limit.decorators.js';
import { RefreshProductUseCase } from './application/refresh-product.use-case.js';
import { ResolveProductUseCase } from './application/resolve-product.use-case.js';

const IdOrSlugSchema = z.union([ObjectIdStringSchema, SlugSchema]);

@Controller('v1/products')
export class ProductResolveController {
  constructor(
    private readonly resolveProductUseCase: ResolveProductUseCase,
    private readonly refreshProductUseCase: RefreshProductUseCase,
  ) {}

  @Post('resolve')
  @RateLimit({ scope: 'user', max: 10, windowSeconds: 60 })
  @HttpCode(HttpStatus.ACCEPTED)
  resolveProduct(
    @Body({ schema: ResolveProductSchema }) body: ResolveProductDto,
  ): Promise<ResolveProductResponseDto> {
    return this.resolveProductUseCase.resolveProduct(body);
  }

  @Post(':id/refresh')
  @RateLimit({ scope: 'user', max: 10, windowSeconds: 60 })
  @HttpCode(HttpStatus.ACCEPTED)
  refreshProduct(
    @Param('id', { schema: IdOrSlugSchema }) idOrSlug: string,
  ): Promise<ProductRefreshResponseDto> {
    return this.refreshProductUseCase.refreshProduct(idOrSlug);
  }
}
