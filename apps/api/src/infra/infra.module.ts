import { Global, Inject, Module, type OnModuleDestroy } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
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
import { TransactionService } from './database/transaction.service.js';
import { type ApiEnv, validateEnv } from './env.js';
import { HttpExceptionFilter } from './http/http-exception.filter.js';

function readApiEnv(config: ConfigService<ApiEnv, true>): ApiEnv {
  return {
    NODE_ENV: config.get('NODE_ENV', { infer: true }),
    PORT: config.get('PORT', { infer: true }),
    MONGODB_URI: config.get('MONGODB_URI', { infer: true }),
    BETTER_AUTH_SECRET: config.get('BETTER_AUTH_SECRET', { infer: true }),
    BETTER_AUTH_URL: config.get('BETTER_AUTH_URL', { infer: true }),
    WEB_ORIGIN: config.get('WEB_ORIGIN', { infer: true }),
    INTERNAL_JOB_SECRET: config.get('INTERNAL_JOB_SECRET', { infer: true }),
    GEMINI_API_KEY: config.get('GEMINI_API_KEY', { infer: true }),
    FALLBACK_LLM_API_KEY: config.get('FALLBACK_LLM_API_KEY', { infer: true }),
    FALLBACK_LLM_BASE_URL: config.get('FALLBACK_LLM_BASE_URL', { infer: true }),
    FALLBACK_LLM_MODEL: config.get('FALLBACK_LLM_MODEL', { infer: true }),
    TAVILY_API_KEY: config.get('TAVILY_API_KEY', { infer: true }),
    BREVO_API_KEY: config.get('BREVO_API_KEY', { infer: true }),
    SENTRY_DSN: config.get('SENTRY_DSN', { infer: true }),
  };
}

@Global()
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
      provide: AUTH_MONGO_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnv, true>) =>
        createAuthMongoClient(readApiEnv(config)),
    },
    {
      provide: AUTH_INSTANCE,
      inject: [AUTH_MONGO_CLIENT, ConfigService],
      useFactory: (client: MongoClient, config: ConfigService<ApiEnv, true>) =>
        createAuthInstance(client, readApiEnv(config)),
    },
    AuthGuard,
    HttpExceptionFilter,
    {
      provide: APP_GUARD,
      useExisting: AuthGuard,
    },
    {
      provide: APP_FILTER,
      useExisting: HttpExceptionFilter,
    },
  ],
  exports: [TransactionService, AUTH_INSTANCE, AuthGuard],
})
export class InfraModule implements OnModuleDestroy {
  constructor(
    @Inject(AUTH_MONGO_CLIENT) private readonly authClient: MongoClient,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await this.authClient.close();
  }
}
