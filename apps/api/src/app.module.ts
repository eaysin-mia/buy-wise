import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import type { ApiEnv } from '#infra/env.js';
import { InfraModule } from '#infra/infra.module.js';
import { AiModule } from '#modules/ai/ai.module.js';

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
    AiModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
