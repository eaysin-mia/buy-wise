import { Controller, Get, Query } from '@nestjs/common';
import {
  type CompareQueryDto,
  CompareQuerySchema,
  type CompareResponseDto,
} from '@buywise/dtos/catalog';
import { OptionalAuth } from '#infra/auth/auth.decorators.js';
import { CompareService } from './application/compare.service.js';

@Controller('v1')
export class CompareController {
  constructor(private readonly compare: CompareService) {}

  @Get('compare')
  @OptionalAuth()
  compareVariants(
    @Query({ schema: CompareQuerySchema }) query: CompareQueryDto,
  ): Promise<CompareResponseDto> {
    return this.compare.compareVariants(query);
  }
}
