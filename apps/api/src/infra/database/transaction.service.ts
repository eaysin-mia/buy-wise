import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { ClientSession, Connection } from 'mongoose';

@Injectable()
export class TransactionService {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  async withTransaction<T>(
    fn: (session: ClientSession) => Promise<T>,
  ): Promise<T> {
    const session = await this.connection.startSession();
    try {
      let captured: { value: T } | undefined;
      await session.withTransaction(async () => {
        captured = { value: await fn(session) };
      });
      if (!captured) {
        throw new Error('Transaction callback did not produce a result');
      }
      return captured.value;
    } finally {
      await session.endSession();
    }
  }
}
