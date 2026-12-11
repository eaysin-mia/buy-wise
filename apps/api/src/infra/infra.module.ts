import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { getConnectionToken, MongooseModule } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { AuthGuard } from './auth/auth.guard.js';
import { AUTH_INSTANCE, createAuthInstance } from './auth/auth.instance.js';
import { AuthAccountLinkRegistry } from './auth/auth-link-registry.js';
import { InternalSecretGuard } from './auth/internal-secret.guard.js';
import { RolesGuard } from './auth/roles.guard.js';
import { TransactionService } from './database/transaction.service.js';
import { DatabaseHealthService } from './database/database-health.service.js';
import { BrevoEmailAdapter } from './email/brevo-email.adapter.js';
import { createEmailPort } from './email/email.factory.js';
import { EMAIL_PORT, type EmailPort } from './email/email.port.js';
import { ResendEmailAdapter } from './email/resend-email.adapter.js';
import { type ApiEnv, apiEnvFromConfig } from './env.js';
import { HttpExceptionFilter } from './http/http-exception.filter.js';
import { RateLimitGuard } from './rate-limit/rate-limit.guard.js';
import {
  RateLimitBucketDocument,
  RateLimitBucketSchema,
} from './rate-limit/rate-limit.schema.js';
import { RateLimitService } from './rate-limit/rate-limit.service.js';
import { SafeFetcher } from './safe-fetcher.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: RateLimitBucketDocument.name, schema: RateLimitBucketSchema },
    ]),
  ],
  providers: [
    TransactionService,
    DatabaseHealthService,
    ResendEmailAdapter,
    BrevoEmailAdapter,
    {
      provide: EMAIL_PORT,
      inject: [ConfigService, ResendEmailAdapter, BrevoEmailAdapter],
      useFactory: createEmailPort,
    },
    AuthAccountLinkRegistry,
    {
      provide: AUTH_INSTANCE,
      inject: [
        getConnectionToken(),
        ConfigService,
        EMAIL_PORT,
        AuthAccountLinkRegistry,
      ],
      useFactory: (
        connection: Connection,
        config: ConfigService<ApiEnv, true>,
        emailPort: EmailPort,
        linkRegistry: AuthAccountLinkRegistry,
      ) =>
        createAuthInstance(
          connection.getClient(),
          apiEnvFromConfig(config),
          emailPort,
          linkRegistry,
        ),
    },
    SafeFetcher,
    RateLimitService,
    AuthGuard,
    RolesGuard,
    RateLimitGuard,
    InternalSecretGuard,
    HttpExceptionFilter,
    {
      provide: APP_GUARD,
      useExisting: AuthGuard,
    },
    {
      provide: APP_GUARD,
      useExisting: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useExisting: RateLimitGuard,
    },
    {
      provide: APP_FILTER,
      useExisting: HttpExceptionFilter,
    },
  ],
  exports: [
    TransactionService,
    DatabaseHealthService,
    EMAIL_PORT,
    AUTH_INSTANCE,
    AuthAccountLinkRegistry,
    AuthGuard,
    RolesGuard,
    RateLimitGuard,
    RateLimitService,
    InternalSecretGuard,
    SafeFetcher,
  ],
})
export class InfraModule {}
