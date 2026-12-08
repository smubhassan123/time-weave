import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setIncludeDraftsAction } from './preview-action';

const mocks = vi.hoisted(() => ({ author: vi.fn(), save: vi.fn() }));
vi.mock('@/server/auth', () => ({ requireAuthor: () => mocks.author() as unknown }));
vi.mock('@/server/preview', () => ({
  saveIncludeDrafts: (include: boolean) => mocks.save(include) as unknown,
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('the include-drafts action', () => {
  it('keeps the author’s choice', async () => {
    mocks.author.mockResolvedValue({});
    await setIncludeDraftsAction(false);
    await setIncludeDraftsAction(true);
    expect(mocks.save.mock.calls).toEqual([[false], [true]]);
  });

  it('keeps nothing for anyone else', async () => {
    mocks.author.mockRejectedValue(new Error('unauthorized'));
    await expect(setIncludeDraftsAction(true)).rejects.toThrow('unauthorized');
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
