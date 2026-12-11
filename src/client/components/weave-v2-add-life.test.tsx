// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { MAX_SELECTED_ENTITIES } from '@/shared/model';
import type { WeavesV2State } from '@/shared/model';

import { polyfillDialog } from './testing/dialog';
import { WeaveV2AddLife } from './weave-v2-add-life';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next/navigation', () => ({ usePathname: () => '/weaves/v2' }));

beforeAll(polyfillDialog);

const id = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
const life = (index: number, name: string) => ({
  id: id(index),
  name,
  arabic: undefined,
  aliases: [],
  honorific: undefined,
  entityType: 'person' as const,
  honorificKey: null,
  avatarKey: null,
  events: 3,
  lifespan: null,
});
const [MUHAMMAD, ABU_BAKR, UMAR] = [life(1, 'Muhammad'), life(2, 'Abū Bakr'), life(3, 'ʿUmar')];
const lives = [MUHAMMAD, ABU_BAKR, UMAR];
const PERIOD = id(20);

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

const mount = (
  state: WeavesV2State = { entities: [MUHAMMAD.id] },
  release: number | null = null,
  all = lives,
) => {
  act(() => {
    root.render(<WeaveV2AddLife release={release} state={state} lives={all} />);
  });
};
const button = () =>
  [...container.querySelectorAll('button')].find((one) => one.textContent === '+ Add a life');
const dialog = () => container.querySelector('dialog');
const links = () =>
  [...container.querySelectorAll('dialog a')].map((link) => [
    link.textContent.replace(/\d+ events?›$/, ''),
    link.getAttribute('href'),
  ]);
const type = (value: string) => {
  const input = container.querySelector('dialog input[type="search"]');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

describe('"+ Add a life" of weave v2’s toolbar', () => {
  it('opens a sheet that lists the lives not yet in the weave, each a link to the weave with it added', () => {
    mount();
    expect(dialog()?.hasAttribute('open')).toBe(false);
    act(() => {
      button()?.click();
    });
    expect(dialog()?.hasAttribute('open')).toBe(true);
    expect(links()).toEqual([
      ['Abū Bakr', `/weaves/v2?entities=${MUHAMMAD.id},${ABU_BAKR.id}`],
      ['ʿUmar', `/weaves/v2?entities=${MUHAMMAD.id},${UMAR.id}`],
    ]);
  });

  it('keeps one height, whatever the results', () => {
    mount();
    expect(dialog()?.className).toContain('fixed');
  });

  it('keeps the period, the view and the pinned release in the address of a pick', () => {
    mount({ entities: [MUHAMMAD.id], period: PERIOD, view: 'list', sharedOnly: true }, 4);
    expect(links()[0]?.[1]).toBe(
      `/weaves/v2?entities=${MUHAMMAD.id},${ABU_BAKR.id}&period=${PERIOD}&view=list&shared=1&release=4`,
    );
  });

  it('searches the lives, and says when none matches', () => {
    mount();
    act(() => {
      button()?.click();
    });
    type('umar');
    expect(links().map(([name]) => name)).toEqual(['ʿUmar']);
    type('zzz');
    expect(links()).toEqual([]);
    expect(container.querySelector('dialog [role="status"]')?.textContent).toBe(
      'No lives to add match “zzz”.',
    );
  });

  it('closes when a life is chosen, and starts the next search afresh', () => {
    mount();
    act(() => {
      button()?.click();
    });
    type('umar');
    const link = container.querySelector<HTMLAnchorElement>('dialog a');
    // The browser would follow the link; here it is the sheet that is looked at.
    link?.addEventListener('click', (event) => {
      event.preventDefault();
    });
    act(() => {
      link?.click();
    });
    expect(dialog()?.hasAttribute('open')).toBe(false);
    expect(container.querySelector<HTMLInputElement>('dialog input')?.value).toBe('');
  });

  it('cannot add to a weave that holds the most lives', () => {
    const entities = Array.from({ length: MAX_SELECTED_ENTITIES }, (_, n) => id(100 + n));
    mount({ entities });
    expect(button()?.hasAttribute('disabled')).toBe(true);
    mount({ entities: entities.slice(1) });
    expect(button()?.hasAttribute('disabled')).toBe(false);
  });
});
