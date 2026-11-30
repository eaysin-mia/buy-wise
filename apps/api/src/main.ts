import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { toNodeHandler } from 'better-auth/node';
import express from 'express';
import { AppModule, ObserveInstrument } from './app.module.js';
import {
  AUTH_INSTANCE,
  type AuthInstance,
} from './infra/auth/auth.instance.js';
import { configureApp } from './infra/http/configure-app.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
    instrument: ObserveInstrument,
    logger: new ConsoleLogger({
      json: process.env.NODE_ENV === 'production',
    }),
  });

  configureApp(app);

  // Mount Better Auth natively on Express 5 before JSON body parsing
  const auth = app.get<AuthInstance>(AUTH_INSTANCE);
  const server = app.getHttpAdapter().getInstance() as express.Express;
  server.all('/api/auth/*splat', toNodeHandler(auth));

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  await app.listen(process.env.PORT ?? 3001);
}

await bootstrap();
