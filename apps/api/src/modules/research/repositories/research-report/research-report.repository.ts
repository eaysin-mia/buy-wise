import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  ModelInfoDto,
  ProductFitDto,
  ReportSectionDraftDto,
} from '@buywise/dtos/ai';
import type {
  ReportBlockDto,
  ReportNoticeDto,
  ReportPriceSnapshotItemDto,
  ReportVerdict,
  ResearchReportDto,
} from '@buywise/dtos/research';
import { type Model, Types } from 'mongoose';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { mapResearchReportToDto } from './research-report.mapper.js';
import {
  type PriceSnapshotSubdocument,
  type ProductFitSubdocument,
  type ReportSectionSubdocument,
  ResearchReportDocument,
} from './research-report.schema.js';

export interface UpsertResearchReportInput {
  readonly sessionId: string;
  readonly userId: string;
  readonly schemaVersion: number;
  readonly verdict: ReportVerdict;
  readonly blocks?: readonly ReportBlockDto[];
  readonly notices?: readonly ReportNoticeDto[];
  readonly sections: readonly ReportSectionDraftDto[];
  readonly fit: readonly ProductFitDto[];
  readonly priceSnapshot: readonly ReportPriceSnapshotItemDto[];
  readonly dataSnapshotAt: Date;
  readonly staleAfter: Date;
  readonly modelInfo: ModelInfoDto;
}

function toObjectIdList(ids: readonly string[]): Types.ObjectId[] {
  return ids
    .filter((id) => Types.ObjectId.isValid(id))
    .slice(0, 20)
    .map((id) => new Types.ObjectId(id));
}

function toSectionSubdoc(
  section: ReportSectionDraftDto,
): ReportSectionSubdocument {
  return {
    key: section.key,
    title: section.title,
    body: section.body,
    claims: section.claims.slice(0, 30).map((claim) => ({
      text: claim.text,
      support: claim.support,
      claimKind: claim.claimKind,
      evidenceIds: toObjectIdList(claim.evidenceIds),
    })),
  };
}

function toFitSubdoc(item: ProductFitDto): ProductFitSubdocument {
  return {
    productId: new Types.ObjectId(item.productId),
    variantId: new Types.ObjectId(item.variantId),
    ...(item.productName ? { productName: item.productName } : {}),
    rank: item.rank,
    passed: item.passed.slice(0, 20).map((badge) => ({
      label: badge.label,
      evidenceIds: toObjectIdList(badge.evidenceIds),
    })),
    tradeoffs: item.tradeoffs.slice(0, 20).map((badge) => ({
      label: badge.label,
      evidenceIds: toObjectIdList(badge.evidenceIds),
    })),
  };
}

function toPriceSnapshotSubdoc(
  snap: ReportPriceSnapshotItemDto,
): PriceSnapshotSubdocument {
  return {
    variantId: new Types.ObjectId(snap.variantId),
    listingId: new Types.ObjectId(snap.listingId),
    sellerId: new Types.ObjectId(snap.sellerId),
    priceMinor: snap.priceMinor,
    currency: snap.currency,
    observedAt: new Date(snap.observedAt),
  };
}

@Injectable()
export class ResearchReportRepository {
  constructor(
    @InjectModel(ResearchReportDocument.name)
    private readonly model: Model<ResearchReportDocument>,
  ) {}

  async findBySessionId(
    sessionId: string,
    tx?: TransactionContext,
  ): Promise<ResearchReportDto | null> {
    if (!Types.ObjectId.isValid(sessionId)) {
      return null;
    }
    const doc = await this.model
      .findOne({ sessionId: new Types.ObjectId(sessionId) })
      .session(TransactionService.unwrapSession(tx) ?? null)
      .lean()
      .exec();
    return doc ? mapResearchReportToDto(doc) : null;
  }

  async upsertBySessionId(
    input: UpsertResearchReportInput,
  ): Promise<ResearchReportDto> {
    const doc = await this.model
      .findOneAndUpdate(
        { sessionId: new Types.ObjectId(input.sessionId) },
        {
          $set: {
            sessionId: new Types.ObjectId(input.sessionId),
            userId: input.userId,
            schemaVersion: input.schemaVersion,
            verdict: input.verdict,
            blocks: (input.blocks ?? []).slice(0, 30),
            notices: (input.notices ?? []).slice(0, 10).map((n) => ({
              code: n.code,
              ...(n.message ? { message: n.message } : {}),
            })),
            sections: input.sections.slice(0, 20).map(toSectionSubdoc),
            fit: input.fit
              .filter(
                (item) =>
                  Types.ObjectId.isValid(item.productId) &&
                  Types.ObjectId.isValid(item.variantId),
              )
              .slice(0, 10)
              .map(toFitSubdoc),
            priceSnapshot: input.priceSnapshot
              .filter(
                (snap) =>
                  Types.ObjectId.isValid(snap.variantId) &&
                  Types.ObjectId.isValid(snap.listingId) &&
                  Types.ObjectId.isValid(snap.sellerId),
              )
              .slice(0, 50)
              .map(toPriceSnapshotSubdoc),
            dataSnapshotAt: input.dataSnapshotAt,
            staleAfter: input.staleAfter,
            modelInfo: input.modelInfo,
          },
        },
        {
          upsert: true,
          returnDocument: 'after',
          runValidators: true,
        },
      )
      .lean()
      .exec();
    if (!doc) {
      throw new Error('Failed to upsert researchReport');
    }
    return mapResearchReportToDto(doc);
  }

  async deleteBySessionId(
    sessionId: string,
    tx?: TransactionContext,
  ): Promise<number> {
    if (!Types.ObjectId.isValid(sessionId)) {
      return 0;
    }
    const session = TransactionService.unwrapSession(tx);
    const res = await this.model
      .deleteOne({ sessionId: new Types.ObjectId(sessionId) }, { session })
      .exec();
    return res.deletedCount;
  }
}
