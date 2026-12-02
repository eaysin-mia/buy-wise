export const ALERT_PUSH_PORT = Symbol('ALERT_PUSH_PORT');

export interface PushTargetSubscription {
  readonly id: string;
  readonly endpoint: string;
  readonly keys: {
    readonly p256dh: string;
    readonly auth: string;
  };
}

export interface PushMessagePayload {
  readonly title: string;
  readonly body: string;
  readonly url: string;
  readonly tag?: string;
}

export type PushDeliveryOutcome = 'SENT' | 'EXPIRED_410' | 'FAILED';

export interface SendPushResult {
  readonly outcome: PushDeliveryOutcome;
  readonly statusCode?: number;
  readonly error?: string;
}

export interface AlertPushPort {
  isConfigured(): boolean;
  getPublicKey(): string | null;
  send(
    subscription: PushTargetSubscription,
    payload: PushMessagePayload,
  ): Promise<SendPushResult>;
}
