import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ObjectIdStringSchema } from '@buywise/dtos';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import {
  type ListSavedProductsQueryDto,
  ListSavedProductsQuerySchema,
  type SavedProductDto,
  type SavedProductListResponseDto,
  type SaveProductDto,
  SaveProductSchema,
  type UpdateSavedProductDto,
  UpdateSavedProductSchema,
  type UpsertUserPreferenceDto,
  UpsertUserPreferenceSchema,
  type UserPreferenceDto,
  type WatchlistResponseDto,
} from '@buywise/dtos/me';
import { IdempotencyKeyHeaderSchema } from '@buywise/dtos/research';
import { Session } from '#infra/auth/auth.decorators.js';
import { IdempotencyKey } from '#infra/http/idempotency-key.decorator.js';
import { MeService } from './application/me.service.js';

@Controller('v1/me')
export class MeController {
  constructor(private readonly meService: MeService) {}

  @Get('preferences')
  getPreferences(
    @Session() session: AuthSessionDto | null,
  ): Promise<UserPreferenceDto> {
    return this.meService.getPreferences(session);
  }

  @Put('preferences')
  upsertPreferences(
    @Session() session: AuthSessionDto | null,
    @Body({ schema: UpsertUserPreferenceSchema }) body: UpsertUserPreferenceDto,
  ): Promise<UserPreferenceDto> {
    return this.meService.upsertPreferences(session, body);
  }

  @Get('saved')
  listSaved(
    @Session() session: AuthSessionDto | null,
    @Query({ schema: ListSavedProductsQuerySchema })
    query: ListSavedProductsQueryDto,
  ): Promise<SavedProductListResponseDto> {
    return this.meService.listSaved(session, query);
  }

  @Post('saved')
  saveProduct(
    @Session() session: AuthSessionDto | null,
    @IdempotencyKey({ schema: IdempotencyKeyHeaderSchema })
    idempotencyKey: string,
    @Body({ schema: SaveProductSchema }) body: SaveProductDto,
  ): Promise<SavedProductDto> {
    return this.meService.saveProduct(session, body, idempotencyKey);
  }

  @Patch('saved/:id')
  updateSaved(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: UpdateSavedProductSchema }) body: UpdateSavedProductDto,
  ): Promise<SavedProductDto> {
    return this.meService.updateSaved(session, id, body);
  }

  @Delete('saved/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteSaved(
    @Session() session: AuthSessionDto | null,
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
  ): Promise<void> {
    return this.meService.deleteSaved(session, id);
  }

  @Get('watchlist')
  getWatchlist(
    @Session() session: AuthSessionDto | null,
  ): Promise<WatchlistResponseDto> {
    return this.meService.getWatchlist(session);
  }
}
