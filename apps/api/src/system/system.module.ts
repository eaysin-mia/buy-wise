import { Module } from '@nestjs/common';
import { InfraModule } from '#infra/infra.module.js';
import { ListingsModule } from '#modules/listings/listings.module.js';
import { InternalJobsController } from './internal-jobs.controller.js';

@Module({
  imports: [InfraModule, ListingsModule],
  controllers: [InternalJobsController],
})
export class SystemModule {}
