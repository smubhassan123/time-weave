import { afterEach, describe, expect, it, vi } from 'vitest';

import { logMetric, routeName } from './log-metric';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('logMetric', () => {
  it('writes one JSON line with the metric name first', () => {
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    logMetric('public_read', { route: '/api/r/:n/order', status: 200, ms: 12.5 });
    expect(write).toHaveBeenCalledTimes(1);
    const line = String(write.mock.calls[0]?.[0]);
    expect(line.endsWith('\n')).toBe(true);
    expect(JSON.parse(line)).toEqual({
      metric: 'public_read',
      route: '/api/r/:n/order',
      status: 200,
      ms: 12.5,
    });
    expect(line.startsWith('{"metric":"public_read"')).toBe(true);
  });
});

describe('routeName', () => {
  it('replaces ids and release numbers, so a line names a route and not a record', () => {
    expect(routeName('/api/r/42/events/0f1e2d3c-4b5a-4697-8899-aabbccddeeff/participants')).toBe(
      '/api/r/:n/events/:id/participants',
    );
    expect(routeName('/r/7')).toBe('/r/:n');
    expect(routeName('/api/releases/current')).toBe('/api/releases/current');
  });
});
