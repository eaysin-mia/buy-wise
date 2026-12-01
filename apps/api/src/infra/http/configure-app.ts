import { Server } from 'node:http';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';

export function configureApp(
  app: NestExpressApplication,
  webOrigin: string,
): void {
  const origins = webOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: origins.length === 1 ? origins[0] : origins,
    credentials: true,
  });

  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.use(helmet());
  app.set('trust proxy', 1);
  app.set('query parser', 'extended');

  const server: unknown = app.getHttpServer();
  if (server instanceof Server) {
    server.keepAliveTimeout = 65_000;
    server.headersTimeout = 66_000;
  }

  app.enableShutdownHooks();
}
