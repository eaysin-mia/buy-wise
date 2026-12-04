import {
  type AuthEmailTemplateOutput,
  escapeEmailHtml,
  renderAuthEmailLayout,
} from './auth-email.layout.js';

export function buildDeleteAccountVerificationEmail(params: {
  readonly email: string;
  readonly url: string;
}): AuthEmailTemplateOutput {
  const safeEmail = escapeEmailHtml(params.email);
  return renderAuthEmailLayout({
    subject: 'Confirm BuyWise account deletion',
    preview: 'Confirm permanent deletion of your BuyWise account.',
    heading: 'Confirm account deletion',
    introHtml: `Click the button below to permanently delete your BuyWise account (<strong>${safeEmail}</strong>).`,
    ctaLabel: 'Confirm account deletion',
    url: params.url,
    footerNote:
      "If you didn't request account deletion, you can safely ignore this email.",
    textContent: [
      'Confirm BuyWise account deletion',
      '',
      `Open this link to confirm deleting ${params.email}:`,
      params.url,
      '',
      "If you didn't request account deletion, you can safely ignore this email.",
    ].join('\n'),
  });
}
