import { Inject, Module, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import type { MongoClient } from 'mongodb';
import { AuthGuard } from './auth/auth.guard.js';
import {
  AUTH_INSTANCE,
  AUTH_MONGO_CLIENT,
  createAuthInstance,
  createAuthMongoClient,
} from './auth/auth.instance.js';
import { InternalSecretGuard } from './auth/internal-secret.guard.js';
import { RolesGuard } from './auth/roles.guard.js';
import { TransactionService } from './database/transaction.service.js';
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
    {
      provide: AUTH_MONGO_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnv, true>) =>
        createAuthMongoClient(apiEnvFromConfig(config)),
    },
    {
      provide: AUTH_INSTANCE,
      inject: [AUTH_MONGO_CLIENT, ConfigService],
      useFactory: (client: MongoClient, config: ConfigService<ApiEnv, true>) =>
        createAuthInstance(client, apiEnvFromConfig(config)),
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
    AUTH_INSTANCE,
    AuthGuard,
    RolesGuard,
    RateLimitGuard,
    RateLimitService,
    InternalSecretGuard,
    SafeFetcher,
  ],
})
export class InfraModule implements OnModuleDestroy {
  constructor(
    @Inject(AUTH_MONGO_CLIENT) private readonly authClient: MongoClient,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await this.authClient.close();
  }
}
