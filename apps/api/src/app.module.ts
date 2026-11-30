import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import type { ApiEnv } from '#infra/env.js';
import { InfraModule } from '#infra/infra.module.js';
import { AdminModule } from '#modules/admin/admin.module.js';
import { AiModule } from '#modules/ai/ai.module.js';
import { CatalogModule } from '#modules/catalog/catalog.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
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
    CatalogModule,
  ],
})
export class AppModule {}
