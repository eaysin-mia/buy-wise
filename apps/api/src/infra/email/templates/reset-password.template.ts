import {
  type AuthEmailTemplateOutput,
  escapeEmailHtml,
  renderAuthEmailLayout,
} from './auth-email.layout.js';

export function buildResetPasswordEmail(params: {
  readonly email: string;
  readonly url: string;
}): AuthEmailTemplateOutput {
  const safeEmail = escapeEmailHtml(params.email);
  return renderAuthEmailLayout({
    subject: 'Reset your BuyWise password',
    preview: 'Reset your BuyWise password using the link inside.',
    heading: 'Reset your password',
    introHtml: `We received a request to reset the password for your BuyWise account (<strong>${safeEmail}</strong>).`,
    ctaLabel: 'Reset password',
    url: params.url,
    footerNote:
      "If you didn't request a password reset, you can safely ignore this email.",
    textContent: [
      'Reset your BuyWise password',
      '',
      `Open this link to reset the password for ${params.email}:`,
      params.url,
      '',
      "If you didn't request a password reset, you can safely ignore this email.",
    ].join('\n'),
  });
}
