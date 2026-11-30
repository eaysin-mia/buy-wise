import { isIP } from 'node:net';
import { Injectable } from '@nestjs/common';
import { SafeFetchBlockedError } from './infra.errors.js';

export type SafeFetchOptions = {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  maxBytes?: number;
  allowedHosts?: readonly string[];
};

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;

function isPrivateOrLoopbackIp(host: string): boolean {
  const normalized = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    normalized === 'localhost' ||
    normalized === '::1' ||
    normalized.startsWith('fe80:') ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd')
  ) {
    return true;
  }
  const ipVersion = isIP(normalized);
  if (ipVersion !== 4) {
    return false;
  }
  const parts = normalized.split('.').map((part) => Number.parseInt(part, 10));
  const a = parts[0] ?? -1;
  const b = parts[1] ?? -1;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

@Injectable()
export class SafeFetcher {
  async fetch(
    rawUrl: string,
    opts: SafeFetchOptions = {},
  ): Promise<{ status: number; headers: Headers; text: string }> {
    const parsed = this.validateUrl(rawUrl, opts.allowedHosts);
    const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const maxBytes = opts.maxBytes ?? DEFAULT_MAX_BYTES;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(parsed.toString(), {
        method: opts.method ?? 'GET',
        headers: opts.headers,
        body: opts.body,
        signal: controller.signal,
        redirect: 'error',
      });

      const contentLengthHeader = response.headers.get('content-length');
      if (contentLengthHeader) {
        const contentLength = Number.parseInt(contentLengthHeader, 10);
        if (!Number.isNaN(contentLength) && contentLength > maxBytes) {
          throw new SafeFetchBlockedError(
            `Response exceeded max size limit (${maxBytes} bytes)`,
          );
        }
      }

      const text = await response.text();
      if (Buffer.byteLength(text, 'utf8') > maxBytes) {
        throw new SafeFetchBlockedError(
          `Response body exceeded max size limit (${maxBytes} bytes)`,
        );
      }

      return {
        status: response.status,
        headers: response.headers,
        text,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  private validateUrl(rawUrl: string, allowedHosts?: readonly string[]): URL {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new SafeFetchBlockedError(`Invalid URL: ${rawUrl}`);
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new SafeFetchBlockedError(
        `Disallowed URL protocol: ${parsed.protocol}`,
      );
    }

    const hostname = parsed.hostname.toLowerCase();
    if (isPrivateOrLoopbackIp(hostname)) {
      throw new SafeFetchBlockedError(
        `SSRF blocked private or loopback host: ${hostname}`,
      );
    }

    if (
      allowedHosts &&
      allowedHosts.length > 0 &&
      !allowedHosts.some(
        (allowed) =>
          hostname === allowed.toLowerCase() ||
          hostname.endsWith(`.${allowed.toLowerCase()}`),
      )
    ) {
      throw new SafeFetchBlockedError(
        `Host ${hostname} is not in the allowlist`,
      );
    }

    return parsed;
  }
}
