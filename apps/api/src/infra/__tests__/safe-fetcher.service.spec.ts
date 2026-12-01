import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SafeFetchBlockedError,
  SafeFetchRateLimitError,
} from '../infra.errors.js';
import { SafeFetcher } from '../safe-fetcher.service.js';

describe('SafeFetcher', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks private and loopback IP addresses against SSRF', async () => {
    const fetcher = new SafeFetcher();
    await expect(fetcher.fetch('http://127.0.0.1/admin')).rejects.toThrow(
      SafeFetchBlockedError,
    );
    await expect(fetcher.fetch('http://192.168.1.10/item')).rejects.toThrow(
      SafeFetchBlockedError,
    );
    await expect(fetcher.fetch('http://10.0.0.1/secret')).rejects.toThrow(
      SafeFetchBlockedError,
    );
  });

  it('blocks disallowed paths when respectsRobotsTxt is enabled', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          'User-agent: *\nDisallow: /private\nAllow: /private/public',
          {
            status: 200,
          },
        ),
      )
      .mockResolvedValueOnce(new Response('ok', { status: 200 }));

    const fetcher = new SafeFetcher();

    await expect(
      fetcher.fetch('https://shop.example.com/private/cart', {
        allowedHosts: ['shop.example.com'],
        respectsRobotsTxt: true,
      }),
    ).rejects.toThrow(SafeFetchBlockedError);

    const allowed = await fetcher.fetch(
      'https://shop.example.com/private/public',
      {
        allowedHosts: ['shop.example.com'],
        respectsRobotsTxt: true,
      },
    );
    expect(allowed.status).toBe(200);
    // robots.txt fetched once (cached) + 1 allowed page request
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('allows requests when robots.txt returns 404 and skips robots.txt when disabled', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('Not Found', { status: 404 }))
      .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }))
      .mockResolvedValueOnce(new Response('{"api":true}', { status: 200 }));

    const fetcher = new SafeFetcher();

    const pageRes = await fetcher.fetch('https://blog.example.com/review', {
      allowedHosts: ['blog.example.com'],
      respectsRobotsTxt: true,
    });
    expect(pageRes.status).toBe(200);

    const apiRes = await fetcher.fetch('https://api.tavily.com/search', {
      method: 'POST',
      allowedHosts: ['api.tavily.com'],
      respectsRobotsTxt: false,
    });
    expect(apiRes.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('enforces per-domain rateLimitPerMinute', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () => new Response('ok', { status: 200 }),
    );
    const fetcher = new SafeFetcher();

    await fetcher.fetch('https://store.example.com/a', {
      allowedHosts: ['store.example.com'],
      rateLimitPerMinute: 2,
    });
    await fetcher.fetch('https://store.example.com/b', {
      allowedHosts: ['store.example.com'],
      rateLimitPerMinute: 2,
    });

    await expect(
      fetcher.fetch('https://store.example.com/c', {
        allowedHosts: ['store.example.com'],
        rateLimitPerMinute: 2,
      }),
    ).rejects.toThrow(SafeFetchRateLimitError);
  });

  it('aborts chunked responses without Content-Length when streamed bytes exceed maxBytes', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(64).fill(65));
        controller.enqueue(new Uint8Array(64).fill(66));
        controller.close();
      },
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(stream, { status: 200 }),
    );
    const fetcher = new SafeFetcher();

    await expect(
      fetcher.fetch('https://store.example.com/huge', {
        allowedHosts: ['store.example.com'],
        maxBytes: 100,
      }),
    ).rejects.toThrow(SafeFetchBlockedError);
  });
});
