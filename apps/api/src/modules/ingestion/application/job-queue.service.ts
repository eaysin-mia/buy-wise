import { Injectable } from '@nestjs/common';
import type { JobType } from '@buywise/dtos';
import type { JobDto, JobPayloadDto } from '@buywise/dtos/sources';
import type { TransactionContext } from '#infra/database/transaction.service.js';
import { JobRepository } from '../repositories/job/job.repository.js';

@Injectable()
export class JobQueueService {
  constructor(private readonly jobs: JobRepository) {}

  enqueue(
    input: {
      type: JobType;
      payload: JobPayloadDto;
      dedupeKey?: string;
      runAtIso?: string;
      maxAttempts?: number;
    },
    tx?: TransactionContext,
  ): Promise<JobDto> {
    return this.jobs.enqueue(input, tx);
  }

  reclaimExpired(nowMs?: number): Promise<number> {
    return this.jobs.reclaimExpired(nowMs);
  }

  claimNextDue(input: {
    workerId: string;
    leaseMs?: number;
    nowMs?: number;
  }): Promise<JobDto | null> {
    return this.jobs.claimNextDue(input);
  }

  complete(jobId: string): Promise<JobDto | null> {
    return this.jobs.complete(jobId);
  }

  failWithBackoff(input: {
    jobId: string;
    errorMessage: string;
    attempts: number;
    maxAttempts: number;
    nowMs?: number;
  }): Promise<JobDto | null> {
    return this.jobs.failWithBackoff(input);
  }
}
