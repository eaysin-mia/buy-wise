import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  CreateEvidenceDto,
  EvidenceDto,
  EvidenceQueryDto,
  PaginatedEvidenceDto,
} from '@buywise/dtos/evidence';
import {
  type ClientSession,
  type Model,
  type QueryFilter,
  Types,
} from 'mongoose';
import {
  buildCursorPage,
  decodeObjectIdCursor,
} from '#infra/database/cursor-pagination.js';
import { isMongoDuplicateKeyError } from '#infra/database/mongo-errors.js';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { mapEvidenceToDto } from './evidence.mapper.js';
import {
  EvidenceDocument,
  type EvidenceHydratedDocument,
} from './evidence.schema.js';

export function computeEvidenceDedupeKey(input: CreateEvidenceDto): string {
  const payload = JSON.stringify({
    sourceId: input.sourceId,
    url: input.url,
    subject: input.subject,
    subjectKey: input.subjectKey ?? null,
    productId: input.productId ?? null,
    variantId: input.variantId ?? null,
    value: input.value ?? input.claim,
  });
  return createHash('sha256').update(payload).digest('hex');
}

@Injectable()
export class EvidenceRepository {
  constructor(
    @InjectModel(EvidenceDocument.name)
    private readonly model: Model<EvidenceDocument>,
  ) {}

  async findById(
    id: string,
    tx?: TransactionContext,
  ): Promise<EvidenceDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const doc = await this.model
      .findById(new Types.ObjectId(id))
      .session(TransactionService.unwrapSession(tx) ?? null)
      .lean()
      .exec();
    return doc ? mapEvidenceToDto(doc) : null;
  }

  async findByIds(ids: readonly string[]): Promise<EvidenceDto[]> {
    const objectIds = [...new Set(ids)]
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (objectIds.length === 0) {
      return [];
    }
    const docs = await this.model
      .find({ _id: { $in: objectIds } })
      .lean()
      .exec();
    return docs.map(mapEvidenceToDto);
  }

  async listForProduct(
    productId: string,
    query: EvidenceQueryDto,
  ): Promise<PaginatedEvidenceDto> {
    const filter: QueryFilter<EvidenceDocument> = {
      productId: new Types.ObjectId(productId),
      status: 'ACTIVE',
    };
    if (query.subject) filter.subject = query.subject;
    if (query.subjectKey) filter.subjectKey = query.subjectKey;
    if (query.claimKind) filter.claimKind = query.claimKind;
    if (query.variantId && Types.ObjectId.isValid(query.variantId)) {
      filter.variantId = new Types.ObjectId(query.variantId);
    }
    if (query.cursor) {
      const cursorId = decodeObjectIdCursor(query.cursor);
      if (cursorId) {
        filter._id = { $lt: cursorId };
      }
    }

    const docs = await this.model
      .find(filter)
      .sort({ _id: -1 })
      .limit(query.limit + 1)
      .lean()
      .exec();

    return buildCursorPage(docs, query.limit, mapEvidenceToDto);
  }

  async findActiveSpecsForProduct(
    productId: string,
    variantId?: string,
    tx?: TransactionContext,
  ): Promise<EvidenceDto[]> {
    const filter: QueryFilter<EvidenceDocument> = {
      productId: new Types.ObjectId(productId),
      subject: 'SPECIFICATION',
      status: 'ACTIVE',
    };
    if (variantId && Types.ObjectId.isValid(variantId)) {
      filter.variantId = new Types.ObjectId(variantId);
    } else {
      filter.variantId = { $exists: false };
    }

    const docs = await this.model
      .find(filter)
      .session(TransactionService.unwrapSession(tx) ?? null)
      .sort({ observedAt: -1 })
      .lean()
      .exec();
    return docs.map(mapEvidenceToDto);
  }

  async upsertWithSupersession(
    dto: CreateEvidenceDto,
    tx?: TransactionContext,
  ): Promise<{ evidence: EvidenceDto; changed: boolean }> {
    const session = TransactionService.unwrapSession(tx);
    const dedupeKey = computeEvidenceDedupeKey(dto);
    const observedAt = dto.observedAt ? new Date(dto.observedAt) : new Date();

    const existing = await this.model
      .findOne({ dedupeKey })
      .session(session ?? null)
      .exec();

    if (existing) {
      if (existing.status === 'SUPERSEDED') {
        const reactivated = await this.model
          .findByIdAndUpdate(
            existing._id,
            {
              $set: { observedAt, status: 'ACTIVE' },
              $unset: { supersededById: 1 },
            },
            { returnDocument: 'after', session },
          )
          .exec();
        if (!reactivated) {
          throw new Error('Evidence reactivation returned no document');
        }
        await this.supersedeSiblings(reactivated, session);
        return { evidence: mapEvidenceToDto(reactivated), changed: true };
      }

      const updated = await this.model
        .findByIdAndUpdate(
          existing._id,
          { $set: { observedAt } },
          { returnDocument: 'after', session },
        )
        .exec();
      if (!updated) throw new Error('Evidence update returned no document');
      return { evidence: mapEvidenceToDto(updated), changed: false };
    }

    // Create new active record, handling rare concurrent dedupeKey race
    let createdDoc: EvidenceHydratedDocument | undefined;
    try {
      const [doc] = await this.model.create(
        [
          {
            subject: dto.subject,
            ...(dto.subjectKey ? { subjectKey: dto.subjectKey } : {}),
            ...(dto.productId && Types.ObjectId.isValid(dto.productId)
              ? { productId: new Types.ObjectId(dto.productId) }
              : {}),
            ...(dto.variantId && Types.ObjectId.isValid(dto.variantId)
              ? { variantId: new Types.ObjectId(dto.variantId) }
              : {}),
            ...(dto.sellerId && Types.ObjectId.isValid(dto.sellerId)
              ? { sellerId: new Types.ObjectId(dto.sellerId) }
              : {}),
            ...(dto.listingId && Types.ObjectId.isValid(dto.listingId)
              ? { listingId: new Types.ObjectId(dto.listingId) }
              : {}),
            sourceId: new Types.ObjectId(dto.sourceId),
            sourceType: dto.sourceType,
            url: dto.url,
            ...(dto.title ? { title: dto.title } : {}),
            claimKind: dto.claimKind,
            claim: dto.claim,
            ...(dto.value ? { value: dto.value } : {}),
            ...(dto.context ? { context: dto.context } : {}),
            confidence: dto.confidence,
            status: 'ACTIVE',
            observedAt,
            ...(dto.snapshot
              ? {
                  snapshot: {
                    ...(dto.snapshot.storageKey
                      ? { storageKey: dto.snapshot.storageKey }
                      : {}),
                    contentHash: dto.snapshot.contentHash,
                    fetchedAt: new Date(dto.snapshot.fetchedAt),
                  },
                }
              : {}),
            extractedBy: dto.extractedBy,
            ...(dto.modelInfo ? { modelInfo: dto.modelInfo } : {}),
            dedupeKey,
          },
        ],
        { session },
      );
      createdDoc = doc;
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        const raced = await this.model
          .findOneAndUpdate(
            { dedupeKey },
            { $set: { observedAt } },
            { returnDocument: 'after', session },
          )
          .exec();
        if (raced) return { evidence: mapEvidenceToDto(raced), changed: false };
      }
      throw err;
    }

    if (!createdDoc) {
      throw new Error('Evidence creation returned no document');
    }

    await this.supersedeSiblings(createdDoc, session);

    return { evidence: mapEvidenceToDto(createdDoc), changed: true };
  }

  private async supersedeSiblings(
    doc: EvidenceHydratedDocument,
    session?: ClientSession,
  ): Promise<void> {
    // Supersede any prior ACTIVE evidence from the same source for the same target/subjectKey
    const supersedeFilter: QueryFilter<EvidenceDocument> = {
      _id: { $ne: doc._id },
      sourceId: doc.sourceId,
      subject: doc.subject,
      status: 'ACTIVE',
      subjectKey: doc.subjectKey ?? { $exists: false },
      productId: doc.productId ?? { $exists: false },
      variantId: doc.variantId ?? { $exists: false },
      sellerId: doc.sellerId ?? { $exists: false },
      listingId: doc.listingId ?? { $exists: false },
    };
    await this.model
      .updateMany(
        supersedeFilter,
        {
          $set: {
            status: 'SUPERSEDED',
            supersededById: doc._id,
          },
        },
        { session },
      )
      .exec();
  }

  async retractById(
    id: string,
    tx?: TransactionContext,
  ): Promise<EvidenceDto | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const session = TransactionService.unwrapSession(tx);
    const doc = await this.model
      .findByIdAndUpdate(
        new Types.ObjectId(id),
        { $set: { status: 'RETRACTED' } },
        { returnDocument: 'after', session },
      )
      .exec();
    return doc ? mapEvidenceToDto(doc) : null;
  }
}
