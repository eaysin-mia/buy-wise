import {
  HttpStatus,
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthGuard } from '#infra/auth/auth.guard.js';
import { AUTH_INSTANCE } from '#infra/auth/auth.instance.js';
import { RolesGuard } from '#infra/auth/roles.guard.js';
import { HttpExceptionFilter } from '#infra/http/http-exception.filter.js';
import { CatalogService } from '../application/catalog.service.js';
import { MergeCatalogUseCase } from '../application/merge-catalog.use-case.js';
import { CatalogController } from '../catalog.controller.js';

const NOW = '2026-12-01T00:00:00.000Z';
const PROD_A_ID = '65f1a2b3c4d5e6f7a8b9c003';
const PROD_B_ID = '65f1a2b3c4d5e6f7a8b9c004';

function makeSession(role: string): AuthSessionDto {
  return {
    user: {
      id: 'user-1',
      email: 'test@example.com',
      name: 'Test User',
      role,
    },
    session: {
      id: 'sess-1',
      userId: 'user-1',
      expiresAt: NOW,
    },
  };
}

describe('CatalogController', () => {
  let app: INestApplication<App> | undefined;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
  });

  async function buildTestApp(session: AuthSessionDto | null) {
    const listBrandsMock = vi.fn<CatalogService['listBrands']>(async () => ({
      items: [],
      nextCursor: null,
    }));
    const mergeProductsMock = vi.fn<MergeCatalogUseCase['mergeProducts']>(
      async () => ({
        id: PROD_B_ID,
        brandId: '65f1a2b3c4d5e6f7a8b9c001',
        categoryId: '65f1a2b3c4d5e6f7a8b9c002',
        name: 'Target',
        normalizedName: 'target',
        slug: 'target-product',
        aliases: [],
        searchText: 'Target',
        lifecycle: { stage: 'CURRENT' },
        images: [],
        specs: [],
        defaultVariantId: '65f1a2b3c4d5e6f7a8b9c005',
        variantCount: 1,
        freshness: {},
        refresh: { state: 'IDLE' },
        origin: 'ADMIN',
        status: 'ACTIVE',
        createdAt: NOW,
        updatedAt: NOW,
      }),
    );
    const removeIdentifierMock = vi.fn<
      CatalogService['removeProductIdentifier']
    >(async () => undefined);

    const mockAuth = {
      api: {
        getSession: vi.fn(async () => session),
      },
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [CatalogController],
      providers: [
        Reflector,
        { provide: AUTH_INSTANCE, useValue: mockAuth },
        AuthGuard,
        RolesGuard,
        HttpExceptionFilter,
        { provide: APP_GUARD, useExisting: AuthGuard },
        { provide: APP_GUARD, useExisting: RolesGuard },
        { provide: APP_FILTER, useExisting: HttpExceptionFilter },
        {
          provide: CatalogService,
          useValue: {
            listBrands: listBrandsMock,
            removeProductIdentifier: removeIdentifierMock,
          },
        },
        {
          provide: MergeCatalogUseCase,
          useValue: {
            mergeProducts: mergeProductsMock,
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();

    return { app, listBrandsMock, mergeProductsMock, removeIdentifierMock };
  }

  it('allows unauthenticated requests on @OptionalAuth() read endpoints', async () => {
    const { app: testApp, listBrandsMock } = await buildTestApp(null);

    await request(testApp.getHttpServer())
      .get('/v1/brands')
      .expect(HttpStatus.OK)
      .expect({ items: [], nextCursor: null });

    expect(listBrandsMock).toHaveBeenCalledWith({ limit: 20 });
  });

  it('returns 401 on admin endpoints when unauthenticated', async () => {
    const { app: testApp } = await buildTestApp(null);

    await request(testApp.getHttpServer())
      .post(`/v1/admin/products/${PROD_A_ID}/merge`)
      .send({ intoId: PROD_B_ID })
      .expect(HttpStatus.UNAUTHORIZED);
  });

  it('returns 403 on admin endpoints when user role is plain "user"', async () => {
    const { app: testApp } = await buildTestApp(makeSession('user'));

    await request(testApp.getHttpServer())
      .post(`/v1/admin/products/${PROD_A_ID}/merge`)
      .send({ intoId: PROD_B_ID })
      .expect(HttpStatus.FORBIDDEN);
  });

  it('returns 200 and calls mergeProducts when role is "editor"', async () => {
    const { app: testApp, mergeProductsMock } = await buildTestApp(
      makeSession('editor'),
    );

    await request(testApp.getHttpServer())
      .post(`/v1/admin/products/${PROD_A_ID}/merge`)
      .send({ intoId: PROD_B_ID })
      .expect(HttpStatus.OK);

    expect(mergeProductsMock).toHaveBeenCalledWith(
      PROD_A_ID,
      PROD_B_ID,
      'user-1',
    );
  });

  it('returns 204 on identifier DELETE when role is "admin"', async () => {
    const { app: testApp, removeIdentifierMock } = await buildTestApp(
      makeSession('admin'),
    );
    const identifierId = '65f1a2b3c4d5e6f7a8b9c099';

    await request(testApp.getHttpServer())
      .delete(`/v1/admin/products/${PROD_A_ID}/identifiers`)
      .send({ identifierId })
      .expect(HttpStatus.NO_CONTENT);

    expect(removeIdentifierMock).toHaveBeenCalledWith(PROD_A_ID, identifierId);
  });
});
