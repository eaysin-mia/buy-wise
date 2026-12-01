import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ObjectIdStringSchema, SlugSchema } from '@buywise/dtos';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import {
  AdminListingQuerySchema,
  type AdminListingQueryDto,
  type ListingDto,
  type PaginatedListingsDto,
  ProductListingsQuerySchema,
  type ProductListingsQueryDto,
  type PublicListingItemDto,
  RejectListingSchema,
  type RejectListingDto,
  RematchListingSchema,
  type RematchListingDto,
} from '@buywise/dtos/listings';
import type { Response } from 'express';
import { z } from 'zod';
import { OptionalAuth, Roles, Session } from '#infra/auth/auth.decorators.js';
import { ListingsService } from './application/listings.service.js';

const IdOrSlugSchema = z.union([ObjectIdStringSchema, SlugSchema]);

@Controller('v1')
export class ListingsController {
  constructor(private readonly listingsService: ListingsService) {}

  @Get('products/:id/listings')
  @OptionalAuth()
  getProductListings(
    @Param('id', { schema: IdOrSlugSchema }) productId: string,
    @Query({ schema: ProductListingsQuerySchema })
    query: ProductListingsQueryDto,
  ): Promise<{ productId: string; items: PublicListingItemDto[] }> {
    return this.listingsService.getProductListings(productId, query);
  }

  @Get('out/:listingId')
  @OptionalAuth()
  async redirectOutbound(
    @Param('listingId', { schema: ObjectIdStringSchema }) listingId: string,
    @Res() res: Response,
  ): Promise<void> {
    const targetUrl = await this.listingsService.resolveOutboundUrl(listingId);
    res.redirect(HttpStatus.FOUND, targetUrl);
  }

  @Get('admin/listings')
  @Roles('editor')
  listAdminQueue(
    @Query({ schema: AdminListingQuerySchema }) query: AdminListingQueryDto,
  ): Promise<PaginatedListingsDto> {
    return this.listingsService.listAdminQueue(query);
  }

  @Post('admin/listings/:id/match')
  @Roles('editor')
  @HttpCode(HttpStatus.OK)
  confirmMatch(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: RematchListingSchema }) body: RematchListingDto,
    @Session() session: AuthSessionDto,
  ): Promise<ListingDto> {
    return this.listingsService.confirmMatch(
      id,
      body.variantId,
      session.user.id,
    );
  }

  @Post('admin/listings/:id/reject')
  @Roles('editor')
  @HttpCode(HttpStatus.OK)
  rejectMatch(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: RejectListingSchema }) body: RejectListingDto,
    @Session() session: AuthSessionDto,
  ): Promise<ListingDto> {
    return this.listingsService.rejectMatch(id, body.reason, session.user.id);
  }

  @Post('admin/listings/:id/block')
  @Roles('editor')
  @HttpCode(HttpStatus.OK)
  blockListing(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Session() session: AuthSessionDto,
  ): Promise<ListingDto> {
    return this.listingsService.blockListing(id, session.user.id);
  }

  @Post('admin/listings/:id/unblock')
  @Roles('editor')
  @HttpCode(HttpStatus.OK)
  unblockListing(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Session() session: AuthSessionDto,
  ): Promise<ListingDto> {
    return this.listingsService.unblockListing(id, session.user.id);
  }
}
