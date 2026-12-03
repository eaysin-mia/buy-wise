import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  PushSubscriptionCreateDto,
  PushSubscriptionDto,
} from '@buywise/dtos/alerts';
import { Model, Types } from 'mongoose';
import type { PushTargetSubscription } from '../push/alert-push.port.js';
import {
  toPushSubscriptionDto,
  toPushTargetSubscription,
} from './alerts.mapper.js';
import {
  PushSubscription,
  type PushSubscriptionDocument,
} from './push-subscription.schema.js';

@Injectable()
export class PushSubscriptionsRepository {
  constructor(
    @InjectModel(PushSubscription.name)
    private readonly model: Model<PushSubscriptionDocument>,
  ) {}

  async upsertForUser(
    userId: string,
    dto: PushSubscriptionCreateDto,
  ): Promise<PushSubscriptionDto> {
    const doc = await this.model
      .findOneAndUpdate(
        { userId, endpoint: dto.endpoint },
        {
          $set: {
            keys: {
              p256dh: dto.keys.p256dh,
              auth: dto.keys.auth,
            },
          },
          $setOnInsert: {
            userId,
            endpoint: dto.endpoint,
          },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .exec();

    return toPushSubscriptionDto(doc);
  }

  async listByUser(userId: string): Promise<PushSubscriptionDto[]> {
    const docs = await this.model
      .find({ userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .exec();
    return docs.map(toPushSubscriptionDto);
  }

  async listTargetsByUser(userId: string): Promise<PushTargetSubscription[]> {
    const docs = await this.model
      .find({ userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .exec();
    return docs.map(toPushTargetSubscription);
  }

  async deleteOwnedById(userId: string, id: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(id)) {
      return false;
    }
    const res = await this.model
      .deleteOne({ _id: new Types.ObjectId(id), userId })
      .exec();
    return res.deletedCount > 0;
  }

  async deleteById(id: string): Promise<void> {
    if (!Types.ObjectId.isValid(id)) {
      return;
    }
    await this.model.deleteOne({ _id: new Types.ObjectId(id) }).exec();
  }
}
