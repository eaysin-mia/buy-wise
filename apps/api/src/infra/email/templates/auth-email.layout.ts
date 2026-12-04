export interface AuthEmailTemplateOutput {
  readonly subject: string;
  readonly htmlContent: string;
  readonly textContent: string;
}

export function escapeEmailHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderAuthEmailLayout(params: {
  readonly preview: string;
  readonly heading: string;
  readonly introHtml: string;
  readonly ctaLabel: string;
  readonly url: string;
  readonly footerNote: string;
  readonly textContent: string;
  readonly subject: string;
}): AuthEmailTemplateOutput {
  const safeUrl = escapeEmailHtml(params.url);
  const safeHeading = escapeEmailHtml(params.heading);
  const safeCta = escapeEmailHtml(params.ctaLabel);
  const safeFooter = escapeEmailHtml(params.footerNote);

  const htmlContent = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeEmailHtml(params.subject)}</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#f6f7f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
    <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeEmailHtml(params.preview)}</span>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:32px;">
      <tr>
        <td>
          <p style="margin:0 0 12px;font-size:13px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:#0f766e;">BuyWise</p>
          <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:600;color:#111827;">${safeHeading}</h1>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#374151;">${params.introHtml}</p>
          <p style="margin:0 0 24px;">
            <a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background-color:#111827;color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">${safeCta}</a>
          </p>
          <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#6b7280;">Or copy and paste this URL into your browser:</p>
          <p style="margin:0 0 24px;font-size:12px;line-height:1.5;word-break:break-all;color:#374151;">${safeUrl}</p>
          <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />
          <p style="margin:0;font-size:12px;line-height:1.5;color:#6b7280;">${safeFooter}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return {
    subject: params.subject,
    htmlContent,
    textContent: params.textContent,
  };
}
