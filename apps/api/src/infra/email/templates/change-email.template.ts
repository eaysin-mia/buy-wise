import {
  type AuthEmailTemplateOutput,
  escapeEmailHtml,
  renderAuthEmailLayout,
} from './auth-email.layout.js';

export function buildChangeEmailConfirmationEmail(params: {
  readonly currentEmail: string;
  readonly newEmail: string;
  readonly url: string;
}): AuthEmailTemplateOutput {
  const safeCurrent = escapeEmailHtml(params.currentEmail);
  const safeNew = escapeEmailHtml(params.newEmail);
  return renderAuthEmailLayout({
    subject: 'Confirm your BuyWise email change',
    preview: `Confirm changing your BuyWise email to ${params.newEmail}.`,
    heading: 'Confirm email change',
    introHtml: `Click the button below to confirm changing your BuyWise email from <strong>${safeCurrent}</strong> to <strong>${safeNew}</strong>.`,
    ctaLabel: 'Confirm email change',
    url: params.url,
    footerNote:
      "If you didn't request this email change, ignore this message and secure your account.",
    textContent: [
      'Confirm your BuyWise email change',
      '',
      `Open this link to confirm changing your email from ${params.currentEmail} to ${params.newEmail}:`,
      params.url,
      '',
      "If you didn't request this change, you can safely ignore this email.",
    ].join('\n'),
  });
}
