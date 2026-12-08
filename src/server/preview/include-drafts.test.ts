import { beforeEach, describe, expect, it, vi } from 'vitest';

import { INCLUDE_DRAFTS_COOKIE, includeDraftsSetting, saveIncludeDrafts } from './include-drafts';

const jar = new Map<string, { value: string; options: unknown }>();
vi.mock('next/headers', () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) => {
        const held = jar.get(name);
        return held === undefined ? undefined : { name, value: held.value };
      },
      set: (name: string, value: string, options: unknown) => {
        jar.set(name, { value, options });
      },
    }),
}));

beforeEach(() => {
  jar.clear();
});

describe('the include-drafts setting', () => {
  it('includes drafts until the author turns them off', async () => {
    expect(await includeDraftsSetting()).toBe(true);
    await saveIncludeDrafts(false);
    expect(await includeDraftsSetting()).toBe(false);
    await saveIncludeDrafts(true);
    expect(await includeDraftsSetting()).toBe(true);
  });

  it('is a cookie only the preview’s addresses are sent, out of reach of scripts', async () => {
    await saveIncludeDrafts(false);
    expect(jar.get(INCLUDE_DRAFTS_COOKIE)?.options).toMatchObject({
      path: '/author/preview',
      httpOnly: true,
      sameSite: 'strict',
    });
  });

  it('reads anything but "off" as on, so a cookie that was tampered with shows more, not less', async () => {
    jar.set(INCLUDE_DRAFTS_COOKIE, { value: 'maybe', options: {} });
    expect(await includeDraftsSetting()).toBe(true);
  });
});
