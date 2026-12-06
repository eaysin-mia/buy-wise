import { Injectable } from '@nestjs/common';

export type AnonymousAccountLinkHandler = (params: {
  readonly anonymousUserId: string;
  readonly newUserId: string;
}) => Promise<void>;

/**
 * Leaf registry in InfraModule allowing feature modules to handle Better Auth
 * anonymous -> permanent account linking without infra importing modules/*.
 */
@Injectable()
export class AuthAccountLinkRegistry {
  private readonly handlers: AnonymousAccountLinkHandler[] = [];

  register(handler: AnonymousAccountLinkHandler): void {
    this.handlers.push(handler);
  }

  async notifyLinked(params: {
    readonly anonymousUserId: string;
    readonly newUserId: string;
  }): Promise<void> {
    for (const handler of this.handlers) {
      await handler(params);
    }
  }
}
