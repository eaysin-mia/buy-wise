import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { JobType } from '@buywise/dtos';
import type { JobDto, JobPayloadDto } from '@buywise/dtos/sources';
import { type Model, Types } from 'mongoose';
import { isMongoDuplicateKeyError } from '#infra/database/mongo-errors.js';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { mapJobToDto } from './job.mapper.js';
import { JobDocument } from './job.schema.js';

const JOB_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const BASE_BACKOFF_MS = 30_000;
const DEFAULT_MAX_ATTEMPTS = 5;

export function computeJobBackoffMs(attempts: number): number {
  const exp = Math.max(1, attempts);
  return 2 ** exp * BASE_BACKOFF_MS;
}

export interface EnqueueJobInput {
  readonly type: JobType;
  readonly payload: JobPayloadDto;
  readonly dedupeKey?: string;
  readonly runAtIso?: string;
  readonly maxAttempts?: number;
}

export interface ClaimNextJobInput {
  readonly workerId: string;
  readonly leaseMs?: number;
  readonly nowMs?: number;
}

export interface ClaimJobByIdInput {
  readonly jobId: string;
  readonly workerId: string;
  readonly leaseMs?: number;
  readonly nowMs?: number;
}

export interface FailJobInput {
  readonly jobId: string;
  readonly errorMessage: string;
  readonly attempts: number;
  readonly maxAttempts: number;
  readonly nowMs?: number;
}

@Injectable()
export class JobRepository {
  constructor(
    @InjectModel(JobDocument.name)
    private readonly model: Model<JobDocument>,
  ) {}

  async enqueue(
    input: EnqueueJobInput,
    tx?: TransactionContext,
  ): Promise<JobDto> {
    const session = TransactionService.unwrapSession(tx);
    const nowMs = Date.now();
    const runAt = input.runAtIso ? new Date(input.runAtIso) : new Date(nowMs);
    const expiresAt = new Date(nowMs + JOB_TTL_MS);

    try {
      const [doc] = await this.model.create(
        [
          {
            type: input.type,
            payload: input.payload,
            status: 'QUEUED',
            isLive: true,
            runAt,
            attempts: 0,
            maxAttempts: input.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,
            ...(input.dedupeKey ? { dedupeKey: input.dedupeKey } : {}),
            expiresAt,
          },
        ],
        { session },
      );
      if (!doc) {
        throw new Error('Job creation returned no document');
      }
      return mapJobToDto(doc);
    } catch (err) {
      if (input.dedupeKey && isMongoDuplicateKeyError(err)) {
        const existing = await this.model
          .findOne({ dedupeKey: input.dedupeKey, isLive: true })
          .session(session ?? null)
          .lean()
          .exec();
        if (existing) {
          return mapJobToDto(existing);
        }
      }
      throw err;
    }
  }

  async reclaimExpired(nowMs = Date.now()): Promise<number> {
    const now = new Date(nowMs);
    const exhaustedRes = await this.model
      .updateMany(
        {
          status: 'RUNNING',
          lockedUntil: { $lte: now },
          $expr: { $gte: ['$attempts', '$maxAttempts'] },
        },
        {
          $set: {
            status: 'DEAD',
            isLive: false,
            lastError: 'Lease expired after reaching maxAttempts',
          },
          $unset: { lockedBy: 1, lockedUntil: 1 },
        },
      )
      .exec();

    const requeuedRes = await this.model
      .updateMany(
        {
          status: 'RUNNING',
          lockedUntil: { $lte: now },
          $expr: { $lt: ['$attempts', '$maxAttempts'] },
        },
        {
          $set: {
            status: 'QUEUED',
            runAt: now,
            lastError: 'Worker lease expired; reclaimed',
          },
          $unset: { lockedBy: 1, lockedUntil: 1 },
        },
      )
      .exec();

    return exhaustedRes.modifiedCount + requeuedRes.modifiedCount;
  }

  async claimNextDue(input: ClaimNextJobInput): Promise<JobDto | null> {
    const nowMs = input.nowMs ?? Date.now();
    const now = new Date(nowMs);
    const lockedUntil = new Date(nowMs + (input.leaseMs ?? 30_000));

    const doc = await this.model
      .findOneAndUpdate(
        {
          status: 'QUEUED',
          runAt: { $lte: now },
        },
        {
          $set: {
            status: 'RUNNING',
            isLive: true,
            lockedBy: input.workerId,
            lockedUntil,
          },
          $inc: { attempts: 1 },
        },
        {
          sort: { runAt: 1 },
          returnDocument: 'after',
          runValidators: true,
        },
      )
      .lean()
      .exec();

    return doc ? mapJobToDto(doc) : null;
  }

  async claimById(input: ClaimJobByIdInput): Promise<JobDto | null> {
    if (!Types.ObjectId.isValid(input.jobId)) {
      return null;
    }
    const nowMs = input.nowMs ?? Date.now();
    const lockedUntil = new Date(nowMs + (input.leaseMs ?? 30_000));

    const doc = await this.model
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(input.jobId),
          status: 'QUEUED',
        },
        {
          $set: {
            status: 'RUNNING',
            isLive: true,
            lockedBy: input.workerId,
            lockedUntil,
          },
          $inc: { attempts: 1 },
        },
        {
          returnDocument: 'after',
          runValidators: true,
        },
      )
      .lean()
      .exec();

    return doc ? mapJobToDto(doc) : null;
  }

  async cancelQueuedByDedupeKey(
    dedupeKey: string,
    reason = 'Cancelled by caller',
  ): Promise<number> {
    const res = await this.model
      .updateMany(
        {
          dedupeKey,
          status: 'QUEUED',
          isLive: true,
        },
        {
          $set: {
            status: 'FAILED',
            isLive: false,
            lastError: reason.slice(0, 1000),
          },
          $unset: { lockedBy: 1, lockedUntil: 1 },
        },
      )
      .exec();
    return res.modifiedCount;
  }

  async complete(jobId: string): Promise<JobDto | null> {
    if (!Types.ObjectId.isValid(jobId)) {
      return null;
    }
    const doc = await this.model
      .findByIdAndUpdate(
        new Types.ObjectId(jobId),
        {
          $set: { status: 'SUCCEEDED', isLive: false },
          $unset: { lockedBy: 1, lockedUntil: 1 },
        },
        { returnDocument: 'after' },
      )
      .exec();
    return doc ? mapJobToDto(doc) : null;
  }

  async failWithBackoff(input: FailJobInput): Promise<JobDto | null> {
    if (!Types.ObjectId.isValid(input.jobId)) {
      return null;
    }
    const nowMs = input.nowMs ?? Date.now();
    const exhausted = input.attempts >= input.maxAttempts;
    const nextRunAt = new Date(nowMs + computeJobBackoffMs(input.attempts));

    const doc = await this.model
      .findByIdAndUpdate(
        new Types.ObjectId(input.jobId),
        {
          $set: {
            status: exhausted ? 'DEAD' : 'QUEUED',
            isLive: !exhausted,
            lastError: input.errorMessage.slice(0, 1000),
            ...(exhausted ? {} : { runAt: nextRunAt }),
          },
          $unset: { lockedBy: 1, lockedUntil: 1 },
        },
        { returnDocument: 'after' },
      )
      .exec();

    return doc ? mapJobToDto(doc) : null;
  }
}
