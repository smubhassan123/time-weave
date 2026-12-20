// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { WeavesV2State } from '@/shared/model';

import { WeaveV2Share } from './weave-v2-share';
import { WeaveV2EveryoneToolbar, WeaveV2Toolbar } from './weave-v2-toolbar';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/weaves/v2',
}));
vi.mock('@/client/reader/current-settings', () => ({
  currentSettings: () => ({ dates: 'ah-ce' }),
}));

const ids = ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'];
const lives = ids.map((id, index) => ({
  id,
  name: `Life ${String(index + 1)}`,
  arabic: undefined,
  honorific: undefined,
  readHref: `/lives/${id}`,
  removeHref: null,
  avatar: { entityType: 'person', honorificKey: null, avatarKey: null },
})) as never;

const state: WeavesV2State = { entities: ids };
const share = <WeaveV2Share names={['Life 1', 'Life 2']} />;

const draw = (node: React.ReactElement) => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(node);
  return host;
};

const weave = (at: WeavesV2State = state) =>
  draw(
    <WeaveV2Toolbar
      title="2 lives"
      release={null}
      state={at}
      lives={lives}
      allLives={[]}
      current="weave"
      weaveHref="/weaves/v2"
      listHref="/weaves/v2?view=list"
      share={share}
      sharedOnly={false}
      bands={[]}
      onSharedOnly={() => undefined}
      onBand={() => undefined}
      backHref="/weaves"
    />,
  );

const everyone = (at: WeavesV2State = state) =>
  draw(<WeaveV2EveryoneToolbar release={null} state={at} share={share} backHref="/weaves" />);

/** The toolbar's controls a phone shows, in document order, by their name: not the web's Weave | List and way back. */
const controls = (host: HTMLElement) =>
  [...host.querySelectorAll<HTMLElement>('button, a')]
    .filter((el) => !el.closest('dialog, [hidden], [class*="back"], [class*="switch"]'))
    .map((el) => el.textContent.trim());

describe('weave v2’s toolbar on a phone (M101)', () => {
  it('has the lives first, with "+ Add a life" last in their row, then Years, Share and View', () => {
    const names = controls(weave());
    const years = names.indexOf('Years');
    expect(names.slice(0, years)).toEqual(['Life 1', 'Life 2', '+ Add a life']);
    expect(names.slice(years)).toEqual(['Years', 'Share', 'View']);
  });

  it('puts the lives in a list of their own, with Years, Share and View outside it', () => {
    const host = weave();
    const row = host.querySelector('ul');
    expect(row?.parentElement?.className).toContain('toolbar');
    expect(row?.querySelectorAll('button, a').length).toBe(5);
    expect(row?.textContent).not.toMatch(/Years|Share|View/);
  });

  it('gives Everyone the same second row: its label in the first, then Years, Share and View', () => {
    const host = everyone();
    expect(controls(host)).toEqual(['Years', 'Share', 'View']);
    expect(host.querySelector('p')?.textContent).toBe('Everyone');
  });

  it('says the years that are set in the Years button, and "Years" when none are', () => {
    const label = (at: WeavesV2State) =>
      weave(at).querySelector('button[class*="years"]')?.textContent;
    expect(label({ ...state, since: '570 CE', until: '610 CE' })).toBe('570 CE – 610 CE');
    expect(label({ ...state, until: '610 CE' })).toBe('Up to 610 CE');
    expect(label({ ...state, since: '1 AH' })).toBe('From 1 AH');
    expect(label(state)).toBe('Years');
  });

  it('names Share and View in words a screen reader reads, with an icon drawn beside Share', () => {
    const host = weave();
    const share = host.querySelector('[class*="share"] > button');
    expect(share?.textContent.trim()).toBe('Share');
    expect(share?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    const view = host.querySelector('[class*="menu"] > div > button');
    expect(view?.textContent.trim()).toBe('View');
    expect(view?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});
