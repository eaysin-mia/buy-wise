import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { createObserveModule } from '@nestjs/observe';
import { type ApiEnv, validateEnv } from '#infra/env.js';
import { InfraModule } from '#infra/infra.module.js';
import { AdminModule } from '#modules/admin/admin.module.js';
import { AiModule } from '#modules/ai/ai.module.js';
import { AlertsModule } from '#modules/alerts/alerts.module.js';
import { CatalogModule } from '#modules/catalog/catalog.module.js';
import { CompareModule } from '#modules/compare/compare.module.js';
import { EvidenceModule } from '#modules/evidence/evidence.module.js';
import { IngestionModule } from '#modules/ingestion/ingestion.module.js';
import { ListingsModule } from '#modules/listings/listings.module.js';
import { MatchingModule } from '#modules/matching/matching.module.js';
import { MeModule } from '#modules/me/me.module.js';
import { PricesModule } from '#modules/prices/prices.module.js';
import { ResearchModule } from '#modules/research/research.module.js';
import { SystemModule } from './system/system.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnv, true>) => ({
        uri: config.get('MONGODB_URI', { infer: true }),
        // Atlas Free M0 (500-conn ceiling) + Cloud Run scale-to-zero sizing
        maxPoolSize: 5,
        minPoolSize: 0,
        maxIdleTimeMS: 30_000,
        serverSelectionTimeoutMS: 5_000,
        connectTimeoutMS: 10_000,
        socketTimeoutMS: 30_000,
        autoIndex: config.get('NODE_ENV', { infer: true }) !== 'production',
      }),
    }),
    ObserveModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnv, true>) => {
        const appKey = config.get('OBSERVE_APP_KEY', { infer: true }) ?? '';
        const appSecret =
          config.get('OBSERVE_APP_SECRET', { infer: true }) ?? '';
        return {
          enabled:
            config.get('NODE_ENV', { infer: true }) === 'production' &&
            Boolean(appKey && appSecret),
          appKey,
          appSecret,
          serviceId: 'buywise-api',
          http: { ignore: ['/health', '/ready'] },
        };
      },
    }),
    InfraModule,
    AdminModule,
    AiModule,
    AlertsModule,
    MeModule,
    CatalogModule,
    IngestionModule,
    EvidenceModule,
    PricesModule,
    CompareModule,
    ListingsModule,
    MatchingModule,
    ResearchModule,
    SystemModule,
  ],
})
export class AppModule {}
