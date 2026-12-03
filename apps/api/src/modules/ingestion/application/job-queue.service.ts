import { Injectable } from '@nestjs/common';
import type { JobDto } from '@buywise/dtos/sources';
import type { TransactionContext } from '#infra/database/transaction.service.js';
import {
  type ClaimJobByIdInput,
  type ClaimNextJobInput,
  type EnqueueJobInput,
  type FailJobInput,
  JobRepository,
} from '../repositories/job/job.repository.js';

@Injectable()
export class JobQueueService {
  constructor(private readonly jobs: JobRepository) {}

  enqueue(input: EnqueueJobInput, tx?: TransactionContext): Promise<JobDto> {
    return this.jobs.enqueue(input, tx);
  }

  reclaimExpired(nowMs?: number): Promise<number> {
    return this.jobs.reclaimExpired(nowMs);
  }

  claimNextDue(input: ClaimNextJobInput): Promise<JobDto | null> {
    return this.jobs.claimNextDue(input);
  }

  claimById(input: ClaimJobByIdInput): Promise<JobDto | null> {
    return this.jobs.claimById(input);
  }

  cancelQueuedByDedupeKey(dedupeKey: string, reason?: string): Promise<number> {
    return this.jobs.cancelQueuedByDedupeKey(dedupeKey, reason);
  }

  complete(jobId: string): Promise<JobDto | null> {
    return this.jobs.complete(jobId);
  }

  failWithBackoff(input: FailJobInput): Promise<JobDto | null> {
    return this.jobs.failWithBackoff(input);
  }
}
