import {
  type AuthEmailTemplateOutput,
  escapeEmailHtml,
  renderAuthEmailLayout,
} from './auth-email.layout.js';

export function buildVerificationEmail(params: {
  readonly email: string;
  readonly url: string;
}): AuthEmailTemplateOutput {
  const safeEmail = escapeEmailHtml(params.email);
  return renderAuthEmailLayout({
    subject: 'Verify your BuyWise email address',
    preview: 'Verify your email address to activate your BuyWise account.',
    heading: 'Verify your email address',
    introHtml: `Click the button below to verify your email address (<strong>${safeEmail}</strong>) for your BuyWise account.`,
    ctaLabel: 'Verify email address',
    url: params.url,
    footerNote: "If you didn't request this email, you can safely ignore it.",
    textContent: [
      'Verify your BuyWise email address',
      '',
      `Open this link to verify ${params.email}:`,
      params.url,
      '',
      "If you didn't request this email, you can safely ignore it.",
    ].join('\n'),
  });
}
