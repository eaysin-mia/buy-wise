import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import helmet from 'helmet';

export function configureApp(
  app: INestApplication,
  webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3000',
): void {
  const origins = webOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: origins.length === 1 ? origins[0] : origins,
    credentials: true,
  });

  app.use(helmet());

  const httpAdapter = app.getHttpAdapter();
  const instance = httpAdapter.getInstance() as {
    set?: (key: string, val: unknown) => void;
  };
  instance.set?.('trust proxy', 1);

  const server = app.getHttpServer() as Server | undefined;
  if (server) {
    server.keepAliveTimeout = 65_000;
    server.headersTimeout = 66_000;
  }

  app.enableShutdownHooks();
}
