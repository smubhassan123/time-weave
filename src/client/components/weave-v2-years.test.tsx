// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DisplaySettings, WeavesV2State } from '@/shared/model';

import { polyfillDialog } from './testing/dialog';
import { WeaveV2Years } from './weave-v2-years';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const router = vi.hoisted(() => ({ push: vi.fn() }));
const settings: { dates: DisplaySettings['dates'] } = vi.hoisted(() => ({ dates: 'ah-ce' }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/client/reader/current-settings', () => ({
  currentSettings: () => ({ dates: settings.dates }),
}));

beforeAll(polyfillDialog);

const [MUHAMMAD, ABU_BAKR] = [
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
];
const PERIOD = '00000000-0000-4000-8000-000000000020';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  router.push.mockReset();
  settings.dates = 'ah-ce';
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
  state: WeavesV2State = { entities: [MUHAMMAD, ABU_BAKR] },
  release: number | null = null,
) => {
  act(() => {
    root.render(
      <WeaveV2Years release={release} state={state} className="years">
        Years
      </WeaveV2Years>,
    );
  });
};
const opener = () => container.querySelector<HTMLButtonElement>(':scope > button');
const dialog = () => container.querySelector('dialog');
const fields = () => [...container.querySelectorAll<HTMLInputElement>('dialog input')];
const press = (label: string) => {
  const button = [...container.querySelectorAll<HTMLButtonElement>('dialog button')].find(
    (one) => one.textContent === label,
  );
  act(() => {
    button?.click();
  });
};
const open = () => {
  act(() => {
    opener()?.click();
  });
};
const type = (at: 0 | 1, value: string) => {
  const input = fields()[at];
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const errors = () =>
  [...container.querySelectorAll('dialog [role="alert"]')].map((e) => e.textContent);

describe('the Years dialog', () => {
  it('is a button with the words it was given, and a sheet that is shut until it is pressed', () => {
    mount();
    expect(opener()?.textContent).toBe('Years');
    expect(opener()?.className).toBe('years');
    expect(dialog()?.hasAttribute('open')).toBe(false);
    open();
    expect(dialog()?.hasAttribute('open')).toBe(true);
    expect(dialog()?.getAttribute('aria-labelledby')).not.toBeNull();
  });

  it('has From and To, both empty and with the placeholder, and keeps its own small height (no fixedHeight)', () => {
    mount();
    open();
    expect(
      [...container.querySelectorAll('dialog label')].map((label) => label.textContent),
    ).toEqual(['From', 'To']);
    expect(fields().map((field) => [field.value, field.placeholder])).toEqual([
      ['', 'e.g. 1 AH or 622'],
      ['', 'e.g. 1 AH or 622'],
    ]);
    expect(dialog()?.className).not.toContain('fixed');
    expect(errors()).toEqual([]);
  });

  it('fills the fields from the address, each time it opens', () => {
    mount({ entities: [MUHAMMAD], since: '1 AH', until: '610 CE' });
    open();
    expect(fields().map((field) => field.value)).toEqual(['1 AH', '610 CE']);
    type(0, 'changed');
    press('Close');
    open();
    expect(fields().map((field) => field.value)).toEqual(['1 AH', '610 CE']);
    mount({ entities: [MUHAMMAD], until: '10 AH' });
    open();
    expect(fields().map((field) => field.value)).toEqual(['', '10 AH']);
  });

  it('opens the address with both years written out in full, and keeps the lives and the display choices', () => {
    mount({ entities: [MUHAMMAD, ABU_BAKR], dates: 'ce', ages: 'solar', open: PERIOD }, 4);
    open();
    type(0, '1 ah');
    type(1, ' 625 CE ');
    press('Show these years');
    expect(router.push).toHaveBeenCalledWith(
      `/weaves/v2?entities=${MUHAMMAD},${ABU_BAKR}&since=1%20AH&until=625%20CE&open=${PERIOD}&dates=ce&ages=solar&release=4`,
    );
    expect(dialog()?.hasAttribute('open')).toBe(false);
  });

  it('applies with one side left empty, so that side stays open', () => {
    mount();
    open();
    type(1, '44 bce');
    press('Show these years');
    expect(router.push).toHaveBeenLastCalledWith(
      `/weaves/v2?entities=${MUHAMMAD},${ABU_BAKR}&until=44%20BCE`,
    );
    open();
    type(0, '11 AH');
    type(1, '');
    press('Show these years');
    expect(router.push).toHaveBeenLastCalledWith(
      `/weaves/v2?entities=${MUHAMMAD},${ABU_BAKR}&since=11%20AH`,
    );
  });

  it('reads a bare number in the first calendar of the reader’s dates, and writes its era', () => {
    mount({});
    open();
    type(0, '5');
    press('Show these years');
    expect(router.push).toHaveBeenLastCalledWith('/weaves/v2?since=5%20AH');
    settings.dates = 'ce-ah';
    open();
    type(0, '622');
    press('Show these years');
    expect(router.push).toHaveBeenLastCalledWith('/weaves/v2?since=622%20CE');
  });

  it('says under the field that is not a year, and changes nothing', () => {
    mount();
    open();
    type(0, 'soon');
    press('Show these years');
    expect(errors()).toEqual(['Type a year, like 5 AH or 625 CE']);
    expect(fields()[0]?.getAttribute('aria-invalid')).toBe('true');
    expect(fields()[1]?.getAttribute('aria-invalid')).toBe('false');
    expect(container.querySelector('dialog [role="alert"]')?.closest('div')).toBe(
      fields()[0]?.closest('label')?.parentElement,
    );
    type(1, 'later');
    press('Show these years');
    expect(errors()).toEqual([
      'Type a year, like 5 AH or 625 CE',
      'Type a year, like 5 AH or 625 CE',
    ]);
    expect(router.push).not.toHaveBeenCalled();
    expect(dialog()?.hasAttribute('open')).toBe(true);
  });

  it('says From must come before To when the first year is after the last, and a same year is fine', () => {
    mount();
    open();
    type(0, '10 AH');
    type(1, '1 AH');
    press('Show these years');
    expect(errors()).toEqual(['From must come before To']);
    expect(fields()[0]?.getAttribute('aria-invalid')).toBe('true');
    expect(router.push).not.toHaveBeenCalled();
    // Two calendars: 700 CE is after 10 AH.
    type(0, '700 CE');
    type(1, '10 AH');
    press('Show these years');
    expect(errors()).toEqual(['From must come before To']);
    type(0, '5 AH');
    type(1, '5 AH');
    expect(errors()).toEqual([]);
    press('Show these years');
    expect(router.push).toHaveBeenLastCalledWith(
      `/weaves/v2?entities=${MUHAMMAD},${ABU_BAKR}&since=5%20AH&until=5%20AH`,
    );
  });

  it('takes the error away as the reader types again', () => {
    mount();
    open();
    type(0, 'soon');
    press('Show these years');
    expect(errors()).toHaveLength(1);
    type(0, '1 AH');
    expect(errors()).toEqual([]);
  });

  it('has Clear drop both years and keep the lives and the display choices', () => {
    mount({
      entities: [MUHAMMAD, ABU_BAKR],
      since: '1 AH',
      until: '10 AH',
      dates: 'ce',
      view: 'list',
    });
    open();
    press('Clear');
    expect(router.push).toHaveBeenCalledWith(
      `/weaves/v2?entities=${MUHAMMAD},${ABU_BAKR}&view=list&dates=ce`,
    );
    expect(dialog()?.hasAttribute('open')).toBe(false);
  });

  it('applies two empty fields as a Clear', () => {
    mount({ entities: [MUHAMMAD], since: '1 AH' });
    open();
    type(0, '');
    press('Show these years');
    expect(router.push).toHaveBeenCalledWith(`/weaves/v2?entities=${MUHAMMAD}`);
  });

  it('gives way to the years a period had, since a period and years never share an address', () => {
    mount({ entities: [MUHAMMAD], period: PERIOD });
    open();
    type(0, '1 AH');
    press('Show these years');
    expect(router.push).toHaveBeenCalledWith(`/weaves/v2?entities=${MUHAMMAD}&since=1%20AH`);
  });

  it('keeps everyone’s events when it moves to other years (M94)', () => {
    mount({ entities: [MUHAMMAD], period: PERIOD, everyone: true });
    open();
    type(0, '1 AH');
    press('Show these years');
    expect(router.push).toHaveBeenCalledWith(
      `/weaves/v2?entities=${MUHAMMAD}&since=1%20AH&everyone=1`,
    );
  });

  it('on the landing, with no lives, opens the years alone in the pinned release', () => {
    mount({}, 3);
    open();
    type(0, '1 AH');
    type(1, '10 AH');
    press('Show these years');
    expect(router.push).toHaveBeenCalledWith('/weaves/v2?since=1%20AH&until=10%20AH&release=3');
  });
});
