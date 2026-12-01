import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { Injectable } from '@nestjs/common';
import {
  SafeFetchBlockedError,
  SafeFetchRateLimitError,
} from './infra.errors.js';

export type SafeFetchOptions = {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  maxBytes?: number;
  allowedHosts?: readonly string[];
  respectsRobotsTxt?: boolean;
  rateLimitPerMinute?: number;
};

interface RobotsRule {
  allow: boolean;
  pathPrefix: string;
}

interface RobotsCacheEntry {
  expiresAtMs: number;
  rules: RobotsRule[];
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;
const ROBOTS_CACHE_TTL_MS = 15 * 60 * 1000;
const ROBOTS_CACHE_MAX_ENTRIES = 500;
const RATE_WINDOW_MS = 60_000;
const DNS_LOOKUP_TIMEOUT_MS = 1_000;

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

function parseRobotsTxt(raw: string): RobotsRule[] {
  const starRules: RobotsRule[] = [];
  const buywiseRules: RobotsRule[] = [];
  let activeAgents: string[] = [];
  let sawDirectiveSinceAgent = false;

  for (const rawLine of raw.split(/\r?\n/)) {
    const commentIdx = rawLine.indexOf('#');
    const line = (
      commentIdx >= 0 ? rawLine.slice(0, commentIdx) : rawLine
    ).trim();
    if (!line) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;

    const directive = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (directive === 'user-agent') {
      if (sawDirectiveSinceAgent) {
        activeAgents = [];
        sawDirectiveSinceAgent = false;
      }
      activeAgents.push(value.toLowerCase());
      continue;
    }

    if (directive !== 'disallow' && directive !== 'allow') {
      continue;
    }
    sawDirectiveSinceAgent = true;

    if (!value) continue;
    const rule: RobotsRule = {
      allow: directive === 'allow',
      pathPrefix: value.startsWith('/') ? value : `/${value}`,
    };
    if (activeAgents.includes('buywise')) {
      buywiseRules.push(rule);
    } else if (activeAgents.includes('*')) {
      starRules.push(rule);
    }
  }

  return buywiseRules.length > 0 ? buywiseRules : starRules;
}

function isPathAllowedByRobots(
  pathWithQuery: string,
  rules: RobotsRule[],
): boolean {
  let matched: RobotsRule | undefined;
  for (const rule of rules) {
    if (!pathWithQuery.startsWith(rule.pathPrefix)) continue;
    if (
      !matched ||
      rule.pathPrefix.length > matched.pathPrefix.length ||
      (rule.pathPrefix.length === matched.pathPrefix.length && rule.allow)
    ) {
      matched = rule;
    }
  }
  return matched ? matched.allow : true;
}

@Injectable()
export class SafeFetcher {
  private readonly robotsCache = new Map<string, RobotsCacheEntry>();
  private readonly domainHits = new Map<string, number[]>();

  async fetch(
    rawUrl: string,
    opts: SafeFetchOptions = {},
  ): Promise<{ status: number; headers: Headers; text: string }> {
    const parsed = await this.validateUrl(rawUrl, opts.allowedHosts);

    if (opts.respectsRobotsTxt) {
      await this.assertRobotsAllowed(parsed, opts);
    }

    if (opts.rateLimitPerMinute !== undefined && opts.rateLimitPerMinute > 0) {
      this.enforceDomainRateLimit(
        parsed.hostname.toLowerCase(),
        opts.rateLimitPerMinute,
      );
    }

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
          await response.body?.cancel().catch(() => undefined);
          throw new SafeFetchBlockedError(
            `Response exceeded max size limit (${maxBytes} bytes)`,
          );
        }
      }

      const text = await this.readResponseTextWithLimit(response, maxBytes);

      return {
        status: response.status,
        headers: response.headers,
        text,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  private async readResponseTextWithLimit(
    response: Response,
    maxBytes: number,
  ): Promise<string> {
    if (!response.body) {
      const text = await response.text();
      if (Buffer.byteLength(text, 'utf8') > maxBytes) {
        throw new SafeFetchBlockedError(
          `Response body exceeded max size limit (${maxBytes} bytes)`,
        );
      }
      return text;
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel().catch(() => undefined);
            throw new SafeFetchBlockedError(
              `Response body exceeded max size limit (${maxBytes} bytes)`,
            );
          }
          chunks.push(value);
        }
      }
    } finally {
      reader.releaseLock();
    }

    return Buffer.concat(chunks, totalBytes).toString('utf8');
  }

  private async assertRobotsAllowed(
    parsed: URL,
    opts: SafeFetchOptions,
  ): Promise<void> {
    const nowMs = Date.now();
    const origin = parsed.origin;
    let entry = this.robotsCache.get(origin);

    if (!entry || entry.expiresAtMs <= nowMs) {
      const robotsUrl = `${origin}/robots.txt`;
      let rules: RobotsRule[];
      try {
        const res = await this.fetch(robotsUrl, {
          method: 'GET',
          allowedHosts: opts.allowedHosts,
          respectsRobotsTxt: false,
          timeoutMs: Math.min(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS, 5_000),
          maxBytes: 256 * 1024,
        });
        if (res.status === 404 || res.status === 410) {
          rules = [];
        } else if (res.status >= 200 && res.status < 300) {
          rules = parseRobotsTxt(res.text);
        } else {
          throw new SafeFetchBlockedError(
            `robots.txt check returned HTTP ${res.status} for ${origin}`,
          );
        }
      } catch (err) {
        if (err instanceof SafeFetchBlockedError) {
          throw err;
        }
        throw new SafeFetchBlockedError(
          `robots.txt fetch failed for ${origin}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }

      if (this.robotsCache.size >= ROBOTS_CACHE_MAX_ENTRIES) {
        const oldestKey = this.robotsCache.keys().next().value;
        if (oldestKey) {
          this.robotsCache.delete(oldestKey);
        }
      }
      entry = { expiresAtMs: nowMs + ROBOTS_CACHE_TTL_MS, rules };
      this.robotsCache.set(origin, entry);
    }

    const pathWithQuery = `${parsed.pathname}${parsed.search}`;
    if (!isPathAllowedByRobots(pathWithQuery, entry.rules)) {
      throw new SafeFetchBlockedError(
        `Blocked by robots.txt policy for ${parsed.origin}${parsed.pathname}`,
      );
    }
  }

  private enforceDomainRateLimit(
    hostname: string,
    limitPerMinute: number,
  ): void {
    const nowMs = Date.now();
    const windowStart = nowMs - RATE_WINDOW_MS;

    // Periodically prune expired host entries to keep map bounded
    if (this.domainHits.size > ROBOTS_CACHE_MAX_ENTRIES) {
      for (const [host, timestamps] of this.domainHits.entries()) {
        const active = timestamps.filter((ts) => ts > windowStart);
        if (active.length === 0) {
          this.domainHits.delete(host);
        } else {
          this.domainHits.set(host, active);
        }
      }
    }

    const recent = (this.domainHits.get(hostname) ?? []).filter(
      (ts) => ts > windowStart,
    );
    if (recent.length >= limitPerMinute) {
      this.domainHits.set(hostname, recent);
      throw new SafeFetchRateLimitError(
        `Domain rate limit reached (${limitPerMinute}/min) for ${hostname}`,
      );
    }
    recent.push(nowMs);
    this.domainHits.set(hostname, recent);
  }

  private async validateUrl(
    rawUrl: string,
    allowedHosts?: readonly string[],
  ): Promise<URL> {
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

    if (isIP(hostname.replace(/^\[|\]$/g, '')) === 0) {
      let dnsTimer: ReturnType<typeof setTimeout> | undefined;
      try {
        const records = await Promise.race([
          lookup(hostname, { all: true }),
          new Promise<null>((resolve) => {
            dnsTimer = setTimeout(() => resolve(null), DNS_LOOKUP_TIMEOUT_MS);
          }),
        ]);
        if (records) {
          for (const record of records) {
            if (isPrivateOrLoopbackIp(record.address)) {
              throw new SafeFetchBlockedError(
                `SSRF blocked host resolving to private/loopback IP: ${hostname}`,
              );
            }
          }
        }
      } catch (err) {
        if (err instanceof SafeFetchBlockedError) {
          throw err;
        }
        // Ignore DNS resolution failures (e.g., offline environments / mocked fetch)
      } finally {
        if (dnsTimer) {
          clearTimeout(dnsTimer);
        }
      }
    }

    return parsed;
  }
}
