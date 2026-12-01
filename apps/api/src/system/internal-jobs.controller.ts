import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Public } from '#infra/auth/auth.decorators.js';
import { InternalSecretGuard } from '#infra/auth/internal-secret.guard.js';
import { ListingsDomain } from '#modules/listings/domain/listings.domain.js';

@Controller('internal/jobs')
export class InternalJobsController {
  constructor(private readonly listingsDomain: ListingsDomain) {}

  @Post('daily')
  @Public()
  @UseGuards(InternalSecretGuard)
  @HttpCode(HttpStatus.OK)
  runDaily(): Promise<{ variantsProcessed: number }> {
    return this.listingsDomain.runDailyPriceRollup();
  }
}
