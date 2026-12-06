import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@/server/http';
import { getCompare } from '@/server/public/compare';
import type { CompareRequest } from '@/server/public/compare';
import { getLives } from '@/server/public/lives';
import { ABU_BAKR, ALI, BADR, HIJRA, createScenario } from '@/server/public/testing/memory-public';
import type { Scenario } from '@/server/public/testing/memory-public';

import ComparePage from './page';

const compare = vi.hoisted(() => ({ get: vi.fn(), lives: vi.fn() }));
vi.mock('../open-link', async () => ({
  openLink: (await import('../testing/open-link')).openAsWritten,
}));
vi.mock('@/server/public/pinned-compare', () => ({ getPinnedCompare: compare.get }));
vi.mock('@/server/public/current-lives', () => ({ getReleaseLives: compare.lives }));
vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  useRouter: () => ({ replace: vi.fn() }),
}));

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

beforeEach(() => {
  compare.get.mockReset();
  compare.lives.mockReset();
  compare.lives.mockImplementation(() => getLives(scenario.deps, scenario.release));
  compare.get.mockImplementation((release: number, request: CompareRequest) =>
    getCompare(scenario.deps, { ...scenario.release, number: release }, request),
  );
});

const render = async (searchParams: Record<string, string | string[] | undefined>, release = '1') =>
  renderToStaticMarkup(
    await ComparePage({
      params: Promise.resolve({ release }),
      searchParams: Promise.resolve(searchParams),
    }),
  );

describe('the compare page', () => {
  it('names the life in view, who took part in the event, and who shared the most', async () => {
    const html = await render({ entities: ALI, event: HIJRA, zoom: '40' });
    expect(html).toContain('Weave in beside Ali');
    expect(html).toContain('In the event you were reading');
    expect(html).toContain('Companion');
    expect(html).toContain('Shared the most with Ali');
    expect(html).toContain('2 shared events');
    expect(html).toContain('aria-label="Include Abu Bakr"');
    expect(html).toContain('The weave opens at');
    expect(html).toContain('type="search"');
    // Nothing is picked yet, so the button waits, and Cancel goes back to the weave.
    expect(html).toContain('disabled');
    expect(html).toContain(
      `href="/r/1/weave?entities=${ALI}&amp;mode=lanes&amp;zoom=40&amp;cursor=event:${HIJRA}"`,
    );
  });

  it('asks for the release of the path, the lives and the event of the query', async () => {
    await render({ entities: `${ALI},${ABU_BAKR}`, event: HIJRA });
    expect(compare.get).toHaveBeenCalledWith(1, { entities: [ALI, ABU_BAKR], eventId: HIJRA });
  });

  it('opens with the lives of ?with= picked, leaving out those already in view and unknown ones', async () => {
    const gone = '00000000-0000-4000-8000-0000000000ff';
    const html = await render({ entities: ALI, with: `${ABU_BAKR},${ALI},${gone}` });
    expect(html).toContain('Weave 2 lives together');
    expect(html).toContain(`href="/r/1/weave?entities=${ALI},${ABU_BAKR}&amp;mode=lanes"`);
    expect(compare.get).toHaveBeenCalledWith(1, { entities: [ALI], eventId: undefined });
  });

  it('leaves the event section out when the link names none', async () => {
    const html = await render({ entities: ALI });
    expect(html).not.toContain('In the event you were reading');
    expect(html).not.toContain('The weave opens at');
  });

  it('is a 404 for a bad query, a bad release, or a life the release does not have', async () => {
    await expect(render({})).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(render({ entities: ALI, zoom: '101' })).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(render({ entities: [ALI, ALI] })).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(render({ entities: ALI, with: 'nobody' })).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(render({ entities: ALI }, '0')).rejects.toThrow('NEXT_NOT_FOUND');
    compare.get.mockRejectedValue(new AppError('not_found', 'No such life'));
    await expect(render({ entities: BADR })).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('lets any other failure through', async () => {
    compare.get.mockRejectedValue(new Error('the database is down'));
    await expect(render({ entities: ALI })).rejects.toThrow('the database is down');
  });
});
