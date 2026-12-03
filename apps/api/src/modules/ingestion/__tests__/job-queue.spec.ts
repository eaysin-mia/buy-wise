import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import {
  computeJobBackoffMs,
  JobRepository,
} from '../repositories/job/job.repository.js';
import { JobDocument } from '../repositories/job/job.schema.js';

function makeJobDoc(
  overrides: {
    status?: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'DEAD';
    isLive?: boolean;
    attempts?: number;
    maxAttempts?: number;
    runAt?: Date;
    dedupeKey?: string;
  } = {},
) {
  const now = new Date('2026-12-01T00:00:00.000Z');
  return {
    _id: new Types.ObjectId('65f1a2b3c4d5e6f7a8b9c010'),
    type: 'REFRESH_LISTING' as const,
    payload: { sourceId: '65f1a2b3c4d5e6f7a8b9c011' },
    status: overrides.status ?? ('QUEUED' as const),
    isLive: overrides.isLive ?? true,
    runAt: overrides.runAt ?? now,
    attempts: overrides.attempts ?? 0,
    maxAttempts: overrides.maxAttempts ?? 5,
    dedupeKey: overrides.dedupeKey,
    createdAt: now,
    updatedAt: now,
    expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
  };
}

describe('JobRepository & backoff', () => {
  it('computes exponential backoff 2^attempts * 30s', () => {
    expect(computeJobBackoffMs(1)).toBe(60_000);
    expect(computeJobBackoffMs(2)).toBe(120_000);
    expect(computeJobBackoffMs(3)).toBe(240_000);
  });

  it('deduplicates live jobs on Mongo 11000 duplicate key error', async () => {
    const existingDoc = makeJobDoc({ dedupeKey: 'source:run:1' });
    const create = vi.fn(async () => {
      throw { code: 11000 };
    });
    const findOne = vi.fn(() => ({
      session: () => ({
        lean: () => ({
          exec: async () => existingDoc,
        }),
      }),
    }));

    const moduleRef = await Test.createTestingModule({
      providers: [
        JobRepository,
        {
          provide: getModelToken(JobDocument.name),
          useValue: { create, findOne },
        },
      ],
    }).compile();

    const repo = moduleRef.get(JobRepository);
    const job = await repo.enqueue({
      type: 'REFRESH_LISTING',
      payload: { sourceId: '65f1a2b3c4d5e6f7a8b9c011' },
      dedupeKey: 'source:run:1',
    });

    expect(job.id).toBe(existingDoc._id.toHexString());
    expect(job.dedupeKey).toBe('source:run:1');
  });

  it('requeues with backoff below maxAttempts and marks DEAD at maxAttempts', async () => {
    const findByIdAndUpdate = vi.fn(
      (_id: Types.ObjectId, update: { $set: Record<string, unknown> }) => ({
        exec: async () =>
          makeJobDoc({
            status: update.$set.status === 'DEAD' ? 'DEAD' : 'QUEUED',
            isLive: Boolean(update.$set.isLive),
          }),
      }),
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        JobRepository,
        {
          provide: getModelToken(JobDocument.name),
          useValue: { findByIdAndUpdate },
        },
      ],
    }).compile();

    const repo = moduleRef.get(JobRepository);
    const nowMs = Date.UTC(2026, 11, 1, 0, 0, 0);

    const retried = await repo.failWithBackoff({
      jobId: '65f1a2b3c4d5e6f7a8b9c010',
      errorMessage: 'Network timeout',
      attempts: 2,
      maxAttempts: 5,
      nowMs,
    });
    expect(retried?.status).toBe('QUEUED');
    expect(retried?.isLive).toBe(true);
    expect(findByIdAndUpdate).toHaveBeenCalledWith(
      expect.any(Types.ObjectId),
      expect.objectContaining({
        $set: expect.objectContaining({
          status: 'QUEUED',
          isLive: true,
          runAt: new Date(nowMs + 120_000),
        }),
      }),
      expect.anything(),
    );

    const dead = await repo.failWithBackoff({
      jobId: '65f1a2b3c4d5e6f7a8b9c010',
      errorMessage: 'Fatal error',
      attempts: 5,
      maxAttempts: 5,
      nowMs,
    });
    expect(dead?.status).toBe('DEAD');
    expect(dead?.isLive).toBe(false);
  });

  it('claims a specific queued job atomically via claimById and cancels live queued jobs by dedupeKey', async () => {
    const claimedDoc = makeJobDoc({
      status: 'RUNNING',
      isLive: true,
      attempts: 1,
    });
    const findOneAndUpdate = vi.fn(() => ({
      lean: () => ({
        exec: async () => claimedDoc,
      }),
    }));
    const updateMany = vi.fn(() => ({
      exec: async () => ({ modifiedCount: 1 }),
    }));

    const moduleRef = await Test.createTestingModule({
      providers: [
        JobRepository,
        {
          provide: getModelToken(JobDocument.name),
          useValue: { findOneAndUpdate, updateMany },
        },
      ],
    }).compile();

    const repo = moduleRef.get(JobRepository);
    const nowMs = Date.UTC(2026, 11, 1, 0, 0, 0);
    const claimed = await repo.claimById({
      jobId: '65f1a2b3c4d5e6f7a8b9c010',
      workerId: 'fastpath-1',
      leaseMs: 45_000,
      nowMs,
    });
    expect(claimed?.status).toBe('RUNNING');
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'QUEUED' }),
      expect.objectContaining({
        $set: expect.objectContaining({
          status: 'RUNNING',
          lockedBy: 'fastpath-1',
          lockedUntil: new Date(nowMs + 45_000),
        }),
        $inc: { attempts: 1 },
      }),
      { returnDocument: 'after', runValidators: true },
    );

    const cancelledCount = await repo.cancelQueuedByDedupeKey(
      'research:65f1a2b3c4d5e6f7a8b9c010',
      'User cancelled',
    );
    expect(cancelledCount).toBe(1);
    expect(updateMany).toHaveBeenCalledWith(
      {
        dedupeKey: 'research:65f1a2b3c4d5e6f7a8b9c010',
        status: 'QUEUED',
        isLive: true,
      },
      expect.objectContaining({
        $set: expect.objectContaining({
          status: 'FAILED',
          isLive: false,
          lastError: 'User cancelled',
        }),
      }),
    );
  });
});
