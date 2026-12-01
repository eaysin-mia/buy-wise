import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { ClientSession, Connection } from 'mongoose';

/**
 * Opaque transaction handle passed across `application/` orchestrators and
 * unwrapped to a Mongoose `ClientSession` exclusively inside `repositories/`.
 */
export interface TransactionContext {
  readonly __txBrand: 'TransactionContext';
}

const SESSION_BY_CONTEXT = new WeakMap<TransactionContext, ClientSession>();

@Injectable()
export class TransactionService {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  static unwrapSession(ctx?: TransactionContext): ClientSession | undefined {
    return ctx ? SESSION_BY_CONTEXT.get(ctx) : undefined;
  }

  async withTransaction<T>(
    fn: (tx: TransactionContext) => Promise<T>,
  ): Promise<T> {
    const session = await this.connection.startSession();
    const tx: TransactionContext = { __txBrand: 'TransactionContext' };
    SESSION_BY_CONTEXT.set(tx, session);
    try {
      let captured: { value: T } | undefined;
      await session.withTransaction(async () => {
        captured = { value: await fn(tx) };
      });
      if (!captured) {
        throw new Error('Transaction callback did not produce a result');
      }
      return captured.value;
    } finally {
      SESSION_BY_CONTEXT.delete(tx);
      await session.endSession();
    }
  }
}
