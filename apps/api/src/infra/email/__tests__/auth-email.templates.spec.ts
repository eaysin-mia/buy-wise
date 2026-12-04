import { describe, expect, it } from 'vitest';
import { buildChangeEmailConfirmationEmail } from '../templates/change-email.template.js';
import { buildDeleteAccountVerificationEmail } from '../templates/delete-account.template.js';
import { buildResetPasswordEmail } from '../templates/reset-password.template.js';
import { buildVerificationEmail } from '../templates/verify-email.template.js';

describe('auth-email.templates', () => {
  it('escapes HTML characters and includes action URL in verification email', () => {
    const out = buildVerificationEmail({
      email: 'alice+test@example.com',
      url: 'https://buywise.app/api/auth/verify-email?token=abc&next=/account',
    });

    expect(out.subject).toContain('Verify');
    expect(out.textContent).toContain(
      'https://buywise.app/api/auth/verify-email?token=abc&next=/account',
    );
    expect(out.htmlContent).toContain(
      'https://buywise.app/api/auth/verify-email?token=abc&amp;next=/account',
    );
    expect(out.htmlContent).toContain('alice+test@example.com');
  });

  it('escapes malicious email/URL values in reset password email', () => {
    const out = buildResetPasswordEmail({
      email: 'bob"<script>@example.com',
      url: 'https://buywise.app/auth/reset-password?token=xyz',
    });

    expect(out.htmlContent).not.toContain('<script>');
    expect(out.htmlContent).toContain('&lt;script&gt;');
    expect(out.textContent).toContain(
      'https://buywise.app/auth/reset-password?token=xyz',
    );
  });

  it('includes both current and new emails in change-email confirmation and supports delete-account', () => {
    const change = buildChangeEmailConfirmationEmail({
      currentEmail: 'old@example.com',
      newEmail: 'new@example.com',
      url: 'https://buywise.app/api/auth/verify-email?token=chg',
    });
    expect(change.htmlContent).toContain('old@example.com');
    expect(change.htmlContent).toContain('new@example.com');

    const del = buildDeleteAccountVerificationEmail({
      email: 'del@example.com',
      url: 'https://buywise.app/api/auth/delete-user/callback?token=d1',
    });
    expect(del.subject).toBe('Confirm BuyWise account deletion');
    expect(del.htmlContent).toContain('del@example.com');
  });
});
