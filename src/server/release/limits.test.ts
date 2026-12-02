import { describe, expect, it } from 'vitest';

import { parseServerEnv } from '@/server/env';

import { DEFAULT_PUBLISH_LIMITS, PublishLimitError, publishLimits } from './limits';

const base = {
  SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_ANON_KEY: 'anon-key-value-1234567890',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-value-abcdefghij',
};

describe('publish limits', () => {
  it('use the defaults when the environment sets nothing', () => {
    expect(publishLimits(parseServerEnv(base))).toEqual(DEFAULT_PUBLISH_LIMITS);
  });

  it('take each limit from its variable, and keep the default of the other', () => {
    const env = parseServerEnv({ ...base, PUBLISH_MAX_GROUP_POINTS: '50' });
    expect(publishLimits(env)).toEqual({
      maxGroupPoints: 50,
      maxRuntimeMs: DEFAULT_PUBLISH_LIMITS.maxRuntimeMs,
    });
  });

  it('a limit error names what was reached and the limit', () => {
    const error = new PublishLimitError('group_points', 30, 20);
    expect(error).toMatchObject({ limit: 'group_points', value: 30, max: 20 });
    expect(error.message).toBe('A group of connected events has 30 points, over the limit of 20');
    expect(new PublishLimitError('runtime_ms', 70_000, 60_000).message).toBe(
      'The publish ran for 70000 ms, over the limit of 60000 ms',
    );
  });
});
