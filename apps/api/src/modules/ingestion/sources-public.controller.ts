import { Controller, Get, Query } from '@nestjs/common';
import {
  type PaginatedPublicSourcesDto,
  type SourceQueryDto,
  SourceQuerySchema,
} from '@buywise/dtos/sources';
import { OptionalAuth } from '#infra/auth/auth.decorators.js';
import { SourcesService } from './application/sources.service.js';

@Controller('v1/sources')
export class SourcesPublicController {
  constructor(private readonly sourcesService: SourcesService) {}

  @Get()
  @OptionalAuth()
  listPublicSources(
    @Query({ schema: SourceQuerySchema }) query: SourceQueryDto,
  ): Promise<PaginatedPublicSourcesDto> {
    return this.sourcesService.listPublicSources(query);
  }
}
