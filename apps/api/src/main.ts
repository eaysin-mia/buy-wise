import { ConsoleLogger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import {
  ExpressAdapter,
  type NestExpressApplication,
} from '@nestjs/platform-express';
import express from 'express';
import { AppModule, ObserveInstrument } from './app.module.js';
import { AUTH_INSTANCE, type AuthInstance } from '#infra/auth/auth.instance.js';
import { type ApiEnv, isProductionProcessEnv } from '#infra/env.js';
import { configureApp } from '#infra/http/configure-app.js';

async function bootstrap() {
  const server = express();
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule,
    new ExpressAdapter(server),
    {
      bodyParser: false,
      instrument: ObserveInstrument,
      logger: new ConsoleLogger({
        json: isProductionProcessEnv(),
        redact: ['password', 'authorization'],
      }),
    },
  );

  const config = app.get(ConfigService<ApiEnv, true>);
  configureApp(app, {
    webOrigin: config.get('WEB_ORIGIN', { infer: true }),
    auth: app.get<AuthInstance>(AUTH_INSTANCE),
  });

  await app.listen(config.get('PORT', { infer: true }));
}

await bootstrap();
