import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { isMongoDuplicateKeyError } from '../database/mongo-errors.js';
import {
  RateLimitBucketDocument,
  type RateLimitBucketHydratedDocument,
} from './rate-limit.schema.js';

export interface RateLimitConsumeResult {
  allowed: boolean;
  count: number;
  limit: number;
  remaining: number;
  resetEpochSeconds: number;
  retryAfterSeconds: number;
}

@Injectable()
export class RateLimitService {
  constructor(
    @InjectModel(RateLimitBucketDocument.name)
    private readonly model: Model<RateLimitBucketHydratedDocument>,
  ) {}

  async consume(input: {
    key: string;
    max: number;
    windowSeconds: number;
    nowMs?: number;
  }): Promise<RateLimitConsumeResult> {
    const nowMs = input.nowMs ?? Date.now();
    const windowMs = input.windowSeconds * 1000;
    const slot = Math.floor(nowMs / windowMs);
    const windowEndMs = (slot + 1) * windowMs;
    const scopedKey = `${input.key}:${slot}`;

    const doc = await this.incrementBucket(scopedKey, windowEndMs);

    const count = doc?.count ?? 1;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((windowEndMs - nowMs) / 1000),
    );

    return {
      allowed: count <= input.max,
      count,
      limit: input.max,
      remaining: Math.max(0, input.max - count),
      resetEpochSeconds: Math.ceil(windowEndMs / 1000),
      retryAfterSeconds,
    };
  }

  private async incrementBucket(
    scopedKey: string,
    windowEndMs: number,
  ): Promise<RateLimitBucketHydratedDocument | null> {
    const update = {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt: new Date(windowEndMs + 5_000) },
    };

    try {
      return await this.model
        .findOneAndUpdate({ bucketKey: scopedKey }, update, {
          upsert: true,
          returnDocument: 'after',
        })
        .exec();
    } catch (err) {
      // Handle rare concurrent first-hit upsert race on unique bucketKey
      if (isMongoDuplicateKeyError(err)) {
        return this.model
          .findOneAndUpdate(
            { bucketKey: scopedKey },
            { $inc: { count: 1 } },
            { returnDocument: 'after' },
          )
          .exec();
      }
      throw err;
    }
  }
}
