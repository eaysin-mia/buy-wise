export const EMAIL_PORT = Symbol('EMAIL_PORT');

export interface SendEmailInput {
  readonly toEmail: string;
  readonly toName?: string;
  readonly subject: string;
  readonly textContent: string;
  readonly htmlContent?: string;
  readonly idempotencyKey?: string;
}

export interface SendEmailResult {
  readonly sent: boolean;
  readonly providerMessageId?: string;
  readonly error?: string;
}

export interface EmailPort {
  send(input: SendEmailInput): Promise<SendEmailResult>;
}
