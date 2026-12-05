import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';

vi.mock('server-only', () => ({}));

const request = (path: string, ip = '203.0.113.9') =>
  new NextRequest(`http://localhost:3000${path}`, { headers: { 'x-forwarded-for': ip } });

let write: MockInstance<typeof process.stdout.write>;

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('SUPABASE_URL', 'http://127.0.0.1:54321');
  vi.stubEnv('SUPABASE_ANON_KEY', 'anon');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service');
  vi.stubEnv('PUBLIC_RATE_LIMIT_PER_MINUTE', '2');
  write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('the proxy', () => {
  it('lets requests through up to the limit, then answers 429 with Retry-After', async () => {
    const { proxy } = await import('./proxy');
    expect(proxy(request('/r/1')).status).toBe(200);
    expect(proxy(request('/api/r/1/order')).status).toBe(200);
    const refused = proxy(request('/r/1/lives/x'));
    expect(refused.status).toBe(429);
    expect(refused.headers.get('retry-after')).toMatch(/^\d+$/u);
    expect(proxy(request('/r/1', '198.51.100.2')).status).toBe(200);
  });

  it('logs a refused request as a metric without the address', async () => {
    const { proxy } = await import('./proxy');
    proxy(request('/r/1'));
    proxy(request('/r/1'));
    proxy(request('/r/1'));
    const lines = write.mock.calls.map(([line]) => String(line));
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0] ?? '')).toEqual({
      metric: 'rate_limited',
      route: '/r/:n',
      scope: 'public',
      retryAfterSeconds: expect.any(Number) as number,
    });
    expect(lines[0]).not.toContain('203.0.113.9');
  });

  it('never limits the author or the health check', async () => {
    const { proxy } = await import('./proxy');
    for (let n = 0; n < 5; n += 1) {
      expect(proxy(request('/author/releases')).status).toBe(200);
      expect(proxy(request('/api/health')).status).toBe(200);
    }
  });
});
