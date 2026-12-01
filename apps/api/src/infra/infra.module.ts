import { Inject, Module, type OnModuleDestroy } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import type { MongoClient } from 'mongodb';
import { AuthGuard } from './auth/auth.guard.js';
import { InternalSecretGuard } from './auth/internal-secret.guard.js';
import { RolesGuard } from './auth/roles.guard.js';
import {
  AUTH_INSTANCE,
  AUTH_MONGO_CLIENT,
  createAuthInstance,
  createAuthMongoClient,
} from './auth/auth.instance.js';
import { TransactionService } from './database/transaction.service.js';
import { type ApiEnv, loadProcessEnv, validateEnv } from './env.js';
import { HttpExceptionFilter } from './http/http-exception.filter.js';
import { SafeFetcher } from './safe-fetcher.service.js';

export const API_ENV = Symbol('API_ENV');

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
        maxPoolSize: 5,
      }),
    }),
  ],
  providers: [
    TransactionService,
    {
      provide: API_ENV,
      useFactory: (): ApiEnv => loadProcessEnv(),
    },
    {
      provide: AUTH_MONGO_CLIENT,
      inject: [API_ENV],
      useFactory: (env: ApiEnv) => createAuthMongoClient(env),
    },
    {
      provide: AUTH_INSTANCE,
      inject: [AUTH_MONGO_CLIENT, API_ENV],
      useFactory: (client: MongoClient, env: ApiEnv) =>
        createAuthInstance(client, env),
    },
    SafeFetcher,
    AuthGuard,
    RolesGuard,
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
      provide: APP_FILTER,
      useExisting: HttpExceptionFilter,
    },
  ],
  exports: [
    API_ENV,
    TransactionService,
    AUTH_INSTANCE,
    AuthGuard,
    RolesGuard,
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
