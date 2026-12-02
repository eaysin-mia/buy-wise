export const ALERT_EMAIL_PORT = Symbol('ALERT_EMAIL_PORT');

export interface SendAlertEmailInput {
  readonly toEmail: string;
  readonly toName?: string;
  readonly subject: string;
  readonly textContent: string;
}

export interface SendAlertEmailResult {
  readonly sent: boolean;
  readonly providerMessageId?: string;
  readonly error?: string;
}

export interface AlertEmailPort {
  send(input: SendAlertEmailInput): Promise<SendAlertEmailResult>;
}
