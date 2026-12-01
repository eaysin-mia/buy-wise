import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { EmbeddingDto, EmbeddingOwnerType } from '@buywise/dtos/ai';
import { type ClientSession, type Model, Types } from 'mongoose';
import { mapEmbeddingToDto } from './embedding.mapper.js';
import {
  EmbeddingDocument,
  type EmbeddingHydratedDocument,
} from './embedding.schema.js';

@Injectable()
export class EmbeddingRepository {
  constructor(
    @InjectModel(EmbeddingDocument.name)
    private readonly model: Model<EmbeddingHydratedDocument>,
  ) {}

  async findByOwnerAndModel(
    ownerType: EmbeddingOwnerType,
    ownerId: string,
    modelName: string,
    session?: ClientSession,
  ): Promise<EmbeddingDto | null> {
    const doc = await this.model
      .findOne({
        ownerType,
        ownerId: new Types.ObjectId(ownerId),
        model: modelName,
      })
      .session(session ?? null)
      .exec();

    return doc ? mapEmbeddingToDto(doc) : null;
  }

  async upsert(
    params: {
      ownerType: EmbeddingOwnerType;
      ownerId: string;
      model: string;
      textHash: string;
      vector: number[];
    },
    session?: ClientSession,
  ): Promise<EmbeddingDto> {
    const doc = await this.model
      .findOneAndUpdate(
        {
          ownerType: params.ownerType,
          ownerId: new Types.ObjectId(params.ownerId),
          model: params.model,
        },
        {
          $set: {
            dimensions: params.vector.length,
            textHash: params.textHash,
            vector: params.vector,
          },
          $setOnInsert: {
            ownerType: params.ownerType,
            ownerId: new Types.ObjectId(params.ownerId),
            model: params.model,
          },
        },
        {
          upsert: true,
          returnDocument: 'after',
          session: session ?? null,
        },
      )
      .exec();

    return mapEmbeddingToDto(doc);
  }
}
