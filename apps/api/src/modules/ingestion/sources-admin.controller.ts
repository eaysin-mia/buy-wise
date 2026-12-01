import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ObjectIdStringSchema } from '@buywise/dtos';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import {
  CreateSourceSchema,
  type CreateSourceDto,
  IngestionRunQuerySchema,
  type IngestionRunQueryDto,
  type PaginatedIngestionRunsDto,
  type PaginatedSourcesDto,
  type SourceDto,
  SourceQuerySchema,
  type SourceQueryDto,
  type TriggerSourceRunDto,
  type TriggerSourceRunResponseDto,
  TriggerSourceRunSchema,
  UpdateSourceSchema,
  type UpdateSourceDto,
} from '@buywise/dtos/sources';
import { Roles, Session } from '#infra/auth/auth.decorators.js';
import { SourcesDomain } from './domain/sources.domain.js';

@Roles('admin')
@Controller('v1/admin')
export class SourcesAdminController {
  constructor(private readonly sourcesDomain: SourcesDomain) {}

  @Get('sources')
  listSources(
    @Query({ schema: SourceQuerySchema }) query: SourceQueryDto,
  ): Promise<PaginatedSourcesDto> {
    return this.sourcesDomain.listSources(query);
  }

  @Post('sources')
  createSource(
    @Body({ schema: CreateSourceSchema }) body: CreateSourceDto,
    @Session() session: AuthSessionDto,
  ): Promise<SourceDto> {
    return this.sourcesDomain.createSource(body, session.user.id);
  }

  @Patch('sources/:id')
  updateSource(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: UpdateSourceSchema }) body: UpdateSourceDto,
    @Session() session: AuthSessionDto,
  ): Promise<SourceDto> {
    return this.sourcesDomain.updateSource(id, body, session.user.id);
  }

  @Post('sources/:id/disable')
  @HttpCode(HttpStatus.OK)
  disableSource(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Session() session: AuthSessionDto,
  ): Promise<SourceDto> {
    return this.sourcesDomain.disableSource(id, session.user.id);
  }

  @Post('sources/:id/run')
  @HttpCode(HttpStatus.ACCEPTED)
  triggerManualRun(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: TriggerSourceRunSchema }) body: TriggerSourceRunDto,
  ): Promise<TriggerSourceRunResponseDto> {
    return this.sourcesDomain.triggerManualRun(id, body);
  }

  @Get('ingestion-runs')
  listIngestionRuns(
    @Query({ schema: IngestionRunQuerySchema }) query: IngestionRunQueryDto,
  ): Promise<PaginatedIngestionRunsDto> {
    return this.sourcesDomain.listIngestionRuns(query);
  }
}
