import { Server } from 'node:http';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { toNodeHandler } from 'better-auth/node';
import helmet from 'helmet';
import type { AuthInstance } from '../auth/auth.instance.js';
import { requestIdMiddleware } from './request-id.middleware.js';

export interface ConfigureAppOptions {
  readonly webOrigin: string;
  readonly auth?: AuthInstance;
}

export function configureApp(
  app: NestExpressApplication,
  options: ConfigureAppOptions,
): void {
  const origins = options.webOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(requestIdMiddleware);
  app.enableCors({
    origin: origins.length === 1 ? origins[0] : origins,
    credentials: true,
  });

  if (options.auth) {
    const server = app.getHttpAdapter().getInstance();
    server.all('/api/auth/*splat', toNodeHandler(options.auth));
  }

  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('urlencoded', { extended: true });

  app.useGlobalPipes(
    new StandardSchemaValidationPipe({ validateCustomDecorators: true }),
  );
  app.use(helmet());
  app.set('trust proxy', 1);
  app.set('query parser', 'extended');

  const server: unknown = app.getHttpServer();
  if (server instanceof Server) {
    server.requestTimeout = 30_000;
    server.keepAliveTimeout = 65_000;
    server.headersTimeout = 66_000;
  }

  app.enableShutdownHooks();
}
