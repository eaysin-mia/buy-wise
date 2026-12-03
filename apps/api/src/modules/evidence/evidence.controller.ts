import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ObjectIdStringSchema, SlugSchema } from '@buywise/dtos';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import type { ResolvedSpecDto } from '@buywise/dtos/catalog';
import {
  type EvidenceDto,
  EvidenceQuerySchema,
  type EvidenceQueryDto,
  type PaginatedEvidenceDto,
  ProductSpecsQuerySchema,
  type ProductSpecsQueryDto,
  RetractEvidenceSchema,
  type RetractEvidenceDto,
} from '@buywise/dtos/evidence';
import { z } from 'zod';
import { OptionalAuth, Roles, Session } from '#infra/auth/auth.decorators.js';
import { EvidenceService } from './application/evidence.service.js';

const IdOrSlugSchema = z.union([ObjectIdStringSchema, SlugSchema]);

@Controller('v1')
export class EvidenceController {
  constructor(private readonly evidenceService: EvidenceService) {}

  @Get('products/:id/specs')
  @OptionalAuth()
  getProductSpecs(
    @Param('id', { schema: IdOrSlugSchema }) productId: string,
    @Query({ schema: ProductSpecsQuerySchema }) query: ProductSpecsQueryDto,
  ): Promise<{ productId: string; specs: ResolvedSpecDto[] }> {
    return this.evidenceService.getProductSpecs(productId, query);
  }

  @Get('products/:id/evidence')
  @OptionalAuth()
  listProductEvidence(
    @Param('id', { schema: IdOrSlugSchema }) productId: string,
    @Query({ schema: EvidenceQuerySchema }) query: EvidenceQueryDto,
  ): Promise<PaginatedEvidenceDto> {
    return this.evidenceService.listProductEvidence(productId, query);
  }

  @Post('admin/evidence/:id/retract')
  @Roles('editor')
  @HttpCode(HttpStatus.OK)
  retractEvidence(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: RetractEvidenceSchema }) body: RetractEvidenceDto,
    @Session() session: AuthSessionDto,
  ): Promise<EvidenceDto> {
    return this.evidenceService.retractEvidence(
      id,
      body.reason,
      session.user.id,
    );
  }
}
