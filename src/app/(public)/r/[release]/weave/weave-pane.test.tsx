// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { polyfillDialog } from '@/client/components/testing/dialog';
import canvasStyles from '@/client/components/weave/weave-canvas.module.css';
import { WeaveView } from '@/client/components/weave/weave-view';
import type { WeaveViewProps } from '@/client/components/weave/weave-view';
import type * as Debounced from '@/client/helpers/use-debounced';
import { getCrossSection } from '@/server/public/cross-section';
import { getEvent } from '@/server/public/events';
import {
  ABU_BAKR,
  ALI,
  BADR,
  CAROL,
  DUELS,
  HIJRA,
  createScenario,
} from '@/server/public/testing/memory-public';
import type { Scenario } from '@/server/public/testing/memory-public';
import { getWeave } from '@/server/public/weave';
import type { Weave } from '@/server/public/weave';
import { id } from '@/server/workspace/testing/builders';
import { EVERYONE, crossSectionAtSchema, hrefs, weaveQuerySchema } from '@/shared/model';
import type { ComparisonState } from '@/shared/model';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const events = vi.hoisted(() => ({ read: vi.fn(), crossSection: vi.fn() }));
vi.mock('@/client/api/use-is-author', () => ({ useIsAuthor: () => false }));
// The reading line settles SETTLE_MS (200 ms) after it stops, and then writes cursor=date:... into
// the address. Tests that check the address without waiting for that hold the line still, so a slow
// runner whose real timer fires mid-test cannot change what they check.
const line = vi.hoisted(() => ({ hold: false }));
vi.mock('@/client/helpers/use-debounced', async (importOriginal) => {
  const { useState } = await import('react');
  const actual = await importOriginal<typeof Debounced>();
  return {
    useDebounced: <T,>(value: T, delay: number): T => {
      const [first] = useState(value);
      const settled = actual.useDebounced(value, delay);
      return line.hold ? first : settled;
    },
  };
});
vi.mock('@/client/api/public-api', () => ({
  publicApi: { event: events.read, crossSection: events.crossSection },
}));

let scenario: Scenario;
let weave: Weave;
beforeAll(async () => {
  polyfillDialog();
  scenario = await createScenario();
  weave = await getWeave(scenario.deps, scenario.release, {
    entities: [ALI, ABU_BAKR],
    from: undefined,
    to: undefined,
    mode: 'lanes',
  });
});

let container: HTMLElement;
let root: Root;
let phone = false;
const scrollTo = vi.fn();

beforeEach(() => {
  phone = false;
  window.history.replaceState(null, '', '/');
  window.matchMedia = ((query: string) => ({
    matches: phone && query.includes('max-width'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
  scrollTo.mockReset();
  HTMLElement.prototype.scrollTo = scrollTo;
  events.read.mockImplementation((_release: number, eventId: string, perspective?: string) =>
    getEvent(scenario.deps, scenario.release, eventId, perspective).then((data) => ({
      ok: true,
      data,
    })),
  );
  events.crossSection.mockImplementation(
    (_release: number, entities: string[], at: string, ages: 'lunar' | 'solar') =>
      getCrossSection(scenario.deps, scenario.release, {
        entities,
        at: crossSectionAtSchema.parse(at),
        ages,
      }).then((data) => ({ ok: true, data })),
  );
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

let rect: { mockRestore: () => void } | null = null;
/**
 * jsdom lays nothing out, so the line never moves. This lays the weave out as a browser would:
 * the scroller at the top of the screen, the line fixed at its top edge (so every event can
 * reach it), and the canvas pushed up by how far the scroller is scrolled; and a scroll to a place does scroll there.
 */
const layOut = () => {
  rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const scrolled = this.closest(`.${canvasStyles.scroller ?? ''}`)?.scrollTop ?? 0;
    const top = this.classList.contains(canvasStyles.plane ?? '') ? -scrolled : 0;
    return new DOMRect(0, top, 0, 0);
  });
  scrollTo.mockImplementation(function (this: HTMLElement, options: ScrollToOptions) {
    Object.defineProperty(this, 'scrollTop', {
      value: options.top ?? 0,
      writable: true,
      configurable: true,
    });
    act(() => {
      this.dispatchEvent(new Event('scroll'));
    });
  });
};

afterEach(() => {
  line.hold = false;
  rect?.mockRestore();
  rect = null;
  act(() => {
    root.unmount();
  });
  container.remove();
  events.read.mockReset();
  events.crossSection.mockReset();
});

const initial = (extra: Partial<WeaveViewProps['initial']> = {}): WeaveViewProps['initial'] => ({
  mode: 'lanes',
  zoom: null,
  sharedOnly: false,
  bands: [],
  eventId: null,
  date: null,
  open: null,
  as: EVERYONE,
  from: null,
  to: null,
  ...extra,
});

async function mount(extra: Partial<WeaveViewProps['initial']> = {}) {
  act(() => {
    root.render(
      <WeaveView
        release={1}
        title="2 lives"
        share={null}
        comparison={weave.comparison}
        lives={weave.lives}
        ongoing={[]}
        passages={weave.passages}
        initial={initial(extra)}
      />,
    );
  });
  await settle();
}

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

/** The mark of a life at an event: the link its dot is (not the lane header, which may link there too). */
const dot = (life: string, eventId: string) => {
  const found = container.querySelector<HTMLAnchorElement>(
    `li[data-lane] > a[href="${hrefs.lifeReading(1, life, eventId)}"]`,
  );
  if (found === null) {
    throw new Error(`no mark of ${life} at ${eventId}`);
  }
  return found;
};

const button = (label: string) => {
  const found = [...container.querySelectorAll('button')].find(
    (candidate) =>
      candidate.textContent === label || candidate.getAttribute('aria-label') === label,
  );
  if (found === undefined) {
    throw new Error(`no button ${label}`);
  }
  return found;
};

const click = async (element: HTMLElement) => {
  act(() => {
    element.click();
  });
  await settle();
};

/** The pane beside the weave, or the sheet over it, which is the dialog named by the event. */
const pane = () => container.querySelector('aside, dialog[open][aria-label]');

/** A button of the open pane: the Close of the pane, not the Close of a dialog elsewhere on the page. */
const paneButton = (label: string) => {
  const found = [...(pane()?.querySelectorAll('button') ?? [])].find(
    (candidate) =>
      candidate.getAttribute('aria-label') === label || candidate.textContent === label,
  );
  if (found === undefined) {
    throw new Error(`no pane button ${label}`);
  }
  return found;
};
const pressed = () =>
  [...(pane()?.querySelectorAll('button[aria-pressed="true"]') ?? [])].map(
    (chip) => chip.textContent,
  );
const address = () => new URL(window.location.href);
const state = () => {
  const { searchParams } = address();
  return weaveQuerySchema.parse(Object.fromEntries(searchParams));
};

describe('opening an event from the weave', () => {
  it('opening from a thread sets the perspective', async () => {
    await mount();
    expect(pane()).toBeNull();

    await click(dot(ALI, BADR));

    expect(pane()?.getAttribute('aria-label')).toBe('Event opened from the weave');
    expect(pane()?.querySelector('h2')?.textContent).toBe('The Battle of Badr');
    expect(events.read).toHaveBeenCalledWith(1, BADR, ALI);
    expect(pressed()).toEqual(['Ali']);
    // Ali's lead card: his role, the headline of his part, and his account, ahead of the story.
    const text = pane()?.textContent ?? '';
    expect(text).toContain('Reading as');
    expect(text).toContain('Held the line');
    expect(text).toContain('Ali held the line at Badr.');
    expect(text).toContain('Others in this event');
    expect(text).toContain('Abu Bakr');
    expect(text).toContain('Stood beside him');
    expect(state()).toMatchObject({
      open: BADR,
      as: ALI,
      cursor: { kind: 'event', eventId: BADR },
    });
  });

  it('opens from another life’s dot as that life, and leaves a ctrl-click to the link', async () => {
    await mount();
    let prevented: boolean | undefined;
    const record = (event: Event) => {
      prevented = event.defaultPrevented;
      event.preventDefault();
    };
    document.addEventListener('click', record);
    act(() => {
      dot(ABU_BAKR, BADR).dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }),
      );
    });
    document.removeEventListener('click', record);
    expect(prevented).toBe(false);
    expect(pane()).toBeNull();

    await click(dot(ABU_BAKR, BADR));
    expect(pressed()).toEqual(['Abu Bakr']);
    expect(events.read).toHaveBeenCalledWith(1, BADR, ABU_BAKR);
  });

  it('offers Everyone and the one life for an event only one life takes part in', async () => {
    await mount();
    await click(dot(ALI, id(20)));
    expect(pane()?.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe(
      'Read this event as',
    );
    expect(pressed()).toEqual(['Ali']);
    expect(pane()?.textContent).toContain('Fought');

    await click(button('Everyone'));
    expect(pressed()).toEqual(['Everyone']);
    expect(events.read).toHaveBeenLastCalledWith(1, id(20), undefined);
    await click(button('Ali'));
    expect(pressed()).toEqual(['Ali']);
  });

  it('switches the perspective with the chips, and the timing never changes', async () => {
    await mount();
    await click(dot(ALI, BADR));
    const title = pane()?.querySelector('h2')?.textContent;

    await click(button('Abu Bakr'));
    expect(pressed()).toEqual(['Abu Bakr']);
    expect(events.read).toHaveBeenLastCalledWith(1, BADR, ABU_BAKR);
    expect(pane()?.textContent).toContain('Others in this event');

    await click(button('Everyone'));
    expect(pressed()).toEqual(['Everyone']);
    expect(events.read).toHaveBeenLastCalledWith(1, BADR, undefined);
    expect(pane()?.textContent).toContain('Everyone in this event');
    expect(pane()?.querySelector('h2')?.textContent).toBe(title);
  });

  it('links to the full story as the life it is read as, else as the event', async () => {
    await mount();
    await click(dot(ALI, BADR));
    const read = () =>
      [...(pane()?.querySelectorAll('a') ?? [])]
        .find((link) => link.textContent === 'Read the full story')
        ?.getAttribute('href');
    expect(read()).toBe(hrefs.lifeReading(1, ALI, BADR));
    await click(button('Everyone'));
    expect(read()).toBe(hrefs.event(1, BADR));
  });

  it('lists the passages tied to the event, each opening its own page', async () => {
    await mount();
    await click(dot(ALI, BADR));
    const text = pane()?.textContent ?? '';
    expect(text).toContain('Revealed in this event');
    expect(text).toContain('Passages about this event');
    const links = [...(pane()?.querySelectorAll('a') ?? [])].map((link) => [
      link.textContent,
      link.getAttribute('href'),
    ]);
    expect(links).toContainEqual([expect.stringContaining('8:9'), hrefs.passage(1, id(70))]);
    expect(links).toContainEqual([expect.stringContaining('8:1-4'), hrefs.passage(1, id(71))]);
  });
});

describe('the pane state in the address', () => {
  beforeEach(() => {
    line.hold = true;
  });

  it('pane state is kept in the URL: open, as, step, and close', async () => {
    await mount();
    const zoom = (): number => {
      const level = state().zoom;
      if (level === undefined) {
        throw new Error('the address has no zoom');
      }
      return level;
    };
    const expected = (open: string | undefined, as: string | undefined, cursor: string) =>
      hrefs.comparison(1, {
        entities: [ALI, ABU_BAKR],
        mode: 'lanes',
        zoom: zoom(),
        eventId: cursor,
        ...(open === undefined ? {} : { open }),
        ...(as === undefined ? {} : { as }),
      });
    const at = () => address().pathname + address().search;

    await click(dot(ALI, BADR));
    expect(at()).toBe(expected(BADR, ALI, BADR));

    await click(button('Abu Bakr'));
    expect(at()).toBe(expected(BADR, ABU_BAKR, BADR));

    await click(button('Everyone'));
    expect(at()).toBe(expected(BADR, undefined, BADR));

    await click(button('Abu Bakr'));
    await click(button('Later ›'));
    expect(at()).toBe(expected(DUELS, ABU_BAKR, DUELS));

    await click(paneButton('Close'));
    expect(at()).toBe(expected(undefined, undefined, DUELS));
    expect(pane()).toBeNull();
  });

  it('opens where the address says, read as who it says', async () => {
    await mount({ open: BADR, as: ABU_BAKR, eventId: HIJRA });
    expect(pane()?.querySelector('h2')?.textContent).toBe('The Battle of Badr');
    expect(pressed()).toEqual(['Abu Bakr']);
    expect(events.read).toHaveBeenCalledWith(1, BADR, ABU_BAKR);
  });

  it('ignores an open event that is not in the weave', async () => {
    await mount({ open: id(99), as: ALI });
    expect(pane()).toBeNull();
    expect(events.read).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
  });

  it('reads as everyone when the life in the address does not take part in the event', async () => {
    await mount({ open: DUELS, as: ALI });
    expect(pane()?.textContent).toContain('The opening single combats');
    expect(events.read).toHaveBeenCalledWith(1, DUELS, undefined);
    expect(pressed()).toEqual(['Everyone']);
  });

  it('reads as everyone when the life in the address is not in the weave', async () => {
    await mount({ open: BADR, as: CAROL });
    expect(events.read).toHaveBeenCalledWith(1, BADR, undefined);
    expect(pane()?.textContent).toContain('Everyone in this event');
  });
});

describe('stepping through the weave with the pane open', () => {
  it('goes Earlier and Later without closing, keeping the life that takes part', async () => {
    await mount();
    await click(dot(ABU_BAKR, BADR));

    await click(button('Later ›'));
    expect(pane()?.querySelector('h2')?.textContent).toBe('The opening single combats');
    expect(pressed()).toEqual(['Abu Bakr']);
    expect(events.read).toHaveBeenLastCalledWith(1, DUELS, ABU_BAKR);
    expect(pane()?.textContent).toContain('Fought in the opening duels');
    expect(button('Later ›').disabled).toBe(true);

    await click(button('‹ Earlier'));
    expect(pane()?.querySelector('h2')?.textContent).toBe('The Battle of Badr');
    expect(pressed()).toEqual(['Abu Bakr']);
    expect(scrollTo).toHaveBeenCalled();
  });

  it('falls back to everyone when the life is not in the event it steps to', async () => {
    await mount();
    await click(dot(ALI, BADR));
    expect(pressed()).toEqual(['Ali']);

    await click(button('Later ›'));
    expect(pane()?.querySelector('h2')?.textContent).toBe('The opening single combats');
    expect(events.read).toHaveBeenLastCalledWith(1, DUELS, undefined);
    expect(state()).toMatchObject({ open: DUELS });
    expect(state().as).toBeUndefined();
  });

  it('reads as the life again when stepping back to an event it takes part in, from the answer it kept', async () => {
    await mount();
    await click(dot(ALI, BADR));
    await click(button('Later ›'));
    expect(pressed()).toEqual(['Everyone']);

    await click(button('‹ Earlier'));
    expect(pressed()).toEqual(['Ali']);
    expect(pane()?.textContent).toContain('Ali held the line at Badr.');
    // Badr as Ali, then the duels as everyone: stepping back asked for nothing more.
    expect(events.read).toHaveBeenCalledTimes(2);
  });
});

describe('the View menu and the floating controls', () => {
  beforeEach(() => {
    line.hold = true;
  });

  // The address a view is kept at, as the weave writes it for the lives of the mount.
  const expectedAt = (view: Omit<ComparisonState, 'entities'>) =>
    hrefs.comparison(1, { entities: [ALI, ABU_BAKR], ...view });
  const at = () => address().pathname + address().search;
  const openMenu = () => click(button('View'));

  it('is closed until it is opened, and Escape and a click elsewhere close it', async () => {
    await mount();
    const panel = () => container.querySelector<HTMLElement>('[aria-label="View options"]');
    expect(button('View').getAttribute('aria-expanded')).toBe('false');
    expect(panel()?.hidden).toBe(true);

    await openMenu();
    expect(button('View').getAttribute('aria-expanded')).toBe('true');
    expect(panel()?.hidden).toBe(false);

    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(panel()?.hidden).toBe(true);

    await openMenu();
    act(() => {
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    });
    expect(panel()?.hidden).toBe(true);
  });

  it('writes the same address as before for lanes or merged, and for each band', async () => {
    await mount();
    await openMenu();
    // The address is written from the first change on.
    await click(button('Merged'));
    const zoom = state().zoom ?? 0;
    const view = (more: { mode?: 'lanes' | 'merged'; bands?: ('revelation' | 'hadith')[] }) =>
      expectedAt({ mode: 'lanes', zoom, bands: [], sharedOnly: false, ...more });

    expect(at()).toBe(view({ mode: 'merged' }));
    await click(button('Lanes'));
    expect(at()).toBe(view({ mode: 'lanes' }));

    await click(button('Revelation'));
    expect(at()).toBe(view({ bands: ['revelation'] }));
    await click(button('Hadith'));
    expect(state().bands).toEqual(['revelation', 'hadith']);
    await click(button('Revelation'));
    expect(at()).toBe(view({ bands: ['hadith'] }));
    await click(button('Hadith'));
    expect(at()).toBe(view({ bands: [] }));
  });

  it('writes shared=1 from the filter that floats over the canvas, and takes it off again', async () => {
    await mount();
    await click(button('Shared moments only'));
    const zoom = state().zoom ?? 0;
    expect(state().shared).toBe('1');
    expect(at()).toBe(expectedAt({ mode: 'lanes', zoom, sharedOnly: true, bands: [] }));
    await click(button('Shared moments only'));
    expect(at()).toBe(expectedAt({ mode: 'lanes', zoom, sharedOnly: false, bands: [] }));
  });

  it('moves the zoom from the buttons that float over the canvas', async () => {
    await mount();
    await click(button('Zoom out'));
    const out = state().zoom ?? 0;
    await click(button('Zoom in'));
    expect(state().zoom).toBe(out + 10);
  });

  it('keeps Jump in the toolbar on the web, and in the View menu on a phone', async () => {
    await mount();
    expect(container.querySelector('[aria-label="View options"] input[type="search"]')).toBeNull();
    expect(container.querySelector('[role="group"] > div input[type="search"]')).not.toBeNull();

    act(() => {
      root.unmount();
    });
    phone = true;
    root = createRoot(container);
    await mount();
    const sheet = [...container.querySelectorAll('dialog')].find(
      (candidate) => candidate.querySelector('h2')?.textContent === 'View options',
    );
    expect(sheet?.querySelector('input[type="search"]')).not.toBeNull();
  });
});

describe('closing the pane', () => {
  it('closes with Escape, keeps where the reader is, and gives focus back to the mark', async () => {
    await mount();
    const mark = dot(ALI, BADR);
    await click(mark);
    expect(pane()?.contains(document.activeElement)).toBe(true);

    act(() => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    });
    expect(pane()).toBeNull();
    expect(document.activeElement).toBe(mark);
    expect(state()).toMatchObject({ cursor: { kind: 'event', eventId: BADR } });
    expect(state().open).toBeUndefined();
    expect(state().as).toBeUndefined();
  });

  it('closes with its button', async () => {
    await mount();
    await click(dot(ALI, BADR));
    await click(paneButton('Close'));
    expect(pane()).toBeNull();
  });
});

describe('Escape', () => {
  it('does nothing while focus is outside the pane, such as in another dialog', async () => {
    await mount();
    await click(dot(ALI, BADR));
    act(() => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(pane()).not.toBeNull();
  });
});

describe('the pane while it loads and when it cannot', () => {
  it('shows the title and date from the weave, then the story', async () => {
    let finish: (value: unknown) => void = () => undefined;
    events.read.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await mount();
    await click(dot(ALI, BADR));
    expect(pane()?.querySelector('h2')?.textContent).toBe('The Battle of Badr');
    // The spinner stands where the story will be, named for a screen reader.
    const spinner = pane()?.querySelector('[role="status"]');
    expect(spinner?.textContent).toBe('Loading the story…');
    expect(spinner?.getAttribute('aria-live')).toBe('polite');
    await act(async () => {
      finish({
        ok: true,
        data: await getEvent(scenario.deps, scenario.release, BADR, ALI),
      });
    });
    expect(pane()?.querySelector('[role="status"]')).toBeNull();
    expect(pane()?.textContent).toContain('Held the line');
  });

  it('says so and tries again on request', async () => {
    events.read.mockResolvedValueOnce({
      ok: false,
      error: { code: 'network', message: 'down', details: [] },
    });
    await mount();
    await click(dot(ALI, BADR));
    expect(pane()?.textContent).toContain('The story could not be loaded.');
    await click(button('Try again'));
    expect(pane()?.textContent).toContain('Held the line');
    expect(events.read).toHaveBeenCalledTimes(2);
  });
});

describe('on a phone', () => {
  beforeEach(() => {
    phone = true;
  });

  it('docks the first tap, opens a full sheet on the second, and steps by name', async () => {
    await mount();
    await click(dot(ALI, BADR));
    expect(pane()).toBeNull();

    await click(dot(ALI, BADR));
    const sheet = pane();
    expect(sheet?.tagName).toBe('DIALOG');
    expect(sheet?.getAttribute('aria-label')).toBe('The Battle of Badr');
    expect(sheet?.textContent).toContain('Held the line');
    expect(sheet?.textContent).toContain('Read in full');
    expect(button('Back to the weave')).toBeDefined();
    // The round buttons are named by the events they step to, and show only ‹ and ›.
    expect(button('Earlier: A battle of many').textContent).toBe('‹');
    expect(button('Later: The opening single combats').textContent).toBe('›');
    await click(button('Later: The opening single combats'));
    expect(pane()?.getAttribute('aria-label')).toBe('The opening single combats');
  });

  it('is one Sheet: a handle over the plate, a body that scrolls whole, and the footer below it', async () => {
    await mount();
    await click(dot(ALI, BADR));
    await click(dot(ALI, BADR));
    const sheet = pane();
    const grip = sheet?.querySelector('[data-sheet-grip]');
    expect(grip?.querySelector('h2')?.textContent).toBe('The Battle of Badr');
    expect(grip?.querySelector('button[aria-label="Back to the weave"]')).not.toBeNull();
    const body = [...(sheet?.children ?? [])].find((child) => child.className.includes('body'));
    // Everything after the plate is in the one scrolling body: the story, the others, the passages.
    expect(body?.textContent).toContain('Held the line');
    expect(body?.textContent).toContain('Others in this event');
    expect(sheet?.lastElementChild?.textContent).toContain('Read in full');
  });

  it('opens the sheet from the docked card too, and closes it with Back to the weave', async () => {
    await mount();
    await click(dot(ABU_BAKR, BADR));
    const card = container.querySelector<HTMLAnchorElement>('section[aria-live] a');
    if (card === null) {
      throw new Error('no docked card');
    }
    await click(card);
    expect(pane()).not.toBeNull();
    expect(pressed()).toEqual(['Abu Bakr']);
    await click(button('Back to the weave'));
    expect(pane()).toBeNull();
  });
});

const wait = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
/**
 * Time passes for the line to be measured after a scroll (React renders what a frame set when the
 * wait ends), then for its debounce and for the answers it asks for.
 */
const settled = async () => {
  await wait(50);
  await wait(300);
};

const panel = () => container.querySelector('[aria-label="At the reading line"]');
const typeInto = (input: HTMLInputElement, value: string) => {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const searchBox = () => {
  const input = container.querySelector<HTMLInputElement>('input[type="search"]');
  if (input === null) {
    throw new Error('no jump input');
  }
  return input;
};
const jump = async (value: string) => {
  typeInto(searchBox(), value);
  await click(button('Jump'));
  await settled();
};

const jumpNote = () => container.querySelector('form [role="status"]')?.textContent;

describe('the reading line and life at a moment', () => {
  it('shows the moment, every life at it, and the nearest events when nothing is on the line', async () => {
    await mount();
    await settled();
    const text = panel()?.textContent ?? '';
    expect(text).toContain('At the reading line');
    // Both lives in words (the scenario dates neither), and the events nearest the line.
    expect(text).toContain('AliPossibly alive: may not yet have been born');
    expect(text).toContain('Abu BakrPossibly alive: may not yet have been born');
    expect(text).toContain('Nothing on the line · nearest');
    expect(text).toContain('↓The Hijra');
    expect(text).toContain('Below the line');
    expect(events.crossSection).toHaveBeenLastCalledWith(
      1,
      [ALI, ABU_BAKR],
      expect.stringMatching(/^date:-?\d+$/),
      'lunar',
    );
  });

  it('shows the spinner while the lives at the moment are read', async () => {
    events.crossSection.mockReturnValueOnce(new Promise(() => undefined));
    await mount();
    await settled();
    const spinner = panel()?.querySelector('[role="status"]');
    expect(spinner?.textContent).toBe('Reading the lives at this moment…');
    expect(panel()?.textContent).not.toContain('Possibly alive');
  });

  it('asks the cross-section once the line has been still, not on the way', async () => {
    await mount();
    expect(events.crossSection).not.toHaveBeenCalled();
    await settled();
    expect(events.crossSection).toHaveBeenCalledTimes(1);
  });

  it('says so, and tries again on request, when the lives cannot be read', async () => {
    events.crossSection.mockResolvedValueOnce({
      ok: false,
      error: { code: 'network', message: 'down', details: [] },
    });
    await mount();
    await settled();
    expect(panel()?.textContent).toContain('The lives at this moment could not be read.');
    await click(button('Try again'));
    await settled();
    expect(panel()?.textContent).toContain('Possibly alive');
  });

  it('gives way to the pane of an open event, and returns when it is closed', async () => {
    await mount();
    await click(dot(ALI, BADR));
    expect(panel()).toBeNull();
    await click(paneButton('Close'));
    expect(panel()).not.toBeNull();
  });

  it('steps Earlier and Later from the line, one event at a time, scrolling there', async () => {
    layOut();
    await mount();
    await settled();
    expect(button('Move the reading line to the event before').hasAttribute('disabled')).toBe(true);
    await click(button('Move the reading line to the event after'));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    await settled();
    expect(state()).toMatchObject({ cursor: { kind: 'event', eventId: HIJRA } });
  });

  it('moves to an event of the list when it is picked', async () => {
    layOut();
    await mount();
    await settled();
    await click(button('↓The Hijra22 Shawwāl 1389 AH1 January 1970 CE · Below the line'));
    expect(scrollTo).toHaveBeenCalled();
    await settled();
    expect(state()).toMatchObject({ cursor: { kind: 'event', eventId: HIJRA } });
  });

  it('writes where the line is in the address when no event is being read', async () => {
    await mount();
    await settled();
    expect(state().cursor?.kind).toBe('instant');
  });
});

describe('Jump', () => {
  it('goes to an event of the weave by name, and says where the line is', async () => {
    layOut();
    await mount();
    await jump('badr');
    expect(jumpNote()).toBe('The reading line is at The Battle of Badr.');
    expect(scrollTo).toHaveBeenCalled();
    expect(state()).toMatchObject({ cursor: { kind: 'event', eventId: BADR } });
  });

  it('writes where the line is in the address once it has left the event it was put on', async () => {
    layOut();
    await mount();
    await jump('badr');
    expect(state()).toMatchObject({ cursor: { kind: 'event', eventId: BADR } });
    const scroller = container.querySelector('[aria-label^="Weave of lives"]');
    Object.defineProperty(scroller, 'scrollTop', { value: 400, configurable: true });
    act(() => {
      scroller?.dispatchEvent(new Event('scroll'));
    });
    await settled();
    expect(state().cursor?.kind).toBe('instant');
  });

  it('goes to a year, as the span of the year, for AH, CE, and BCE', async () => {
    await mount();
    await jump('2 AH');
    expect(jumpNote()).toBe('The reading line is at 2 AH.');
    expect(scrollTo).toHaveBeenCalled();
    await jump('625 CE');
    expect(jumpNote()).toBe('The reading line is at 625 CE.');
    await jump('44 BCE');
    expect(jumpNote()).toBe('The reading line is at 44 BCE.');
  });

  it('says nothing matches, and moves nothing, for words that are neither', async () => {
    await mount();
    await jump('Karbala');
    expect(jumpNote()).toContain('Nothing in this weave matches “Karbala”.');
    expect(scrollTo).not.toHaveBeenCalled();
    typeInto(searchBox(), 'x');
    expect(jumpNote()).toBe('');
  });

  it('does nothing for an empty box', async () => {
    await mount();
    expect(button('Jump').hasAttribute('disabled')).toBe(true);
  });
});

describe('the lives that are not in the open event (FU-84)', () => {
  it('says where each was then, beside the others of the event', async () => {
    await mount();
    await click(dot(ALI, id(20)));
    await settled();
    const text = pane()?.textContent ?? '';
    expect(text).toContain('Not in this event');
    expect(text).toContain(
      'Abu Bakr · Possibly alive: born by then; may have died before or after',
    );
    expect(events.crossSection).toHaveBeenCalledWith(
      1,
      [ALI, ABU_BAKR],
      `event:${id(20)}`,
      'lunar',
    );
  });

  it('lists nobody when every life of the weave takes part', async () => {
    await mount();
    await click(dot(ALI, BADR));
    await settled();
    expect(pane()?.textContent).not.toContain('Not in this event');
  });
});

describe('passages on the weave (M56)', () => {
  const passageLinks = (scope: ParentNode | null) =>
    [...(scope?.querySelectorAll('a') ?? [])].map((link) => link.getAttribute('href'));
  const bandMarks = (name: string) =>
    container.querySelector(`ul[aria-label="${name}"]`)?.querySelectorAll('li') ?? [];
  const markerOf = (eventId: string) =>
    [...container.querySelectorAll('li[data-lane]')].find(
      (mark) =>
        mark.querySelector(`a[href$="/read/${eventId}"]`) !== null &&
        mark.querySelector(`svg.${canvasStyles.passageMark ?? ''}`) !== null,
    );

  it('marks the events that have passages tied to them, by any relation, and no others', async () => {
    await mount();
    // Badr has one passage revealed in it and one about it; the other events have none.
    expect(markerOf(BADR)).toBeDefined();
    expect(markerOf(id(20))).toBeUndefined();
  });

  it('has no band until one is turned on from the filters, then draws it at the events', async () => {
    await mount();
    expect(container.querySelector('ul[aria-label="Revelation"]')).toBeNull();
    expect(button('Revelation').getAttribute('aria-pressed')).toBe('false');
    expect(button('Hadith').getAttribute('aria-pressed')).toBe('false');

    await click(button('Revelation'));
    expect(button('Revelation').getAttribute('aria-pressed')).toBe('true');
    // 8:9 is revealed during Badr, and opens its page from the band.
    expect(passageLinks(container.querySelector('ul[aria-label="Revelation"]'))).toEqual([
      hrefs.passage(1, id(70)),
    ]);
    expect(bandMarks('Revelation')).toHaveLength(1);
    expect(address().search).toContain('bands=revelation');
    expect(state().bands).toEqual(['revelation']);

    await click(button('Hadith'));
    expect(passageLinks(container.querySelector('ul[aria-label="Hadith"]'))).toEqual([
      hrefs.passage(1, id(73)),
    ]);
    expect(state().bands).toEqual(['revelation', 'hadith']);

    await click(button('Revelation'));
    expect(container.querySelector('ul[aria-label="Revelation"]')).toBeNull();
    expect(address().search).toContain('bands=hadith');
    expect(address().search).not.toContain('revelation');
    await click(button('Hadith'));
    expect(address().search).not.toContain('bands=');
  });

  it('opens with the bands the link names, and keeps them in the address of the lives it removes', async () => {
    await mount({ bands: ['hadith'] });
    expect(button('Hadith').getAttribute('aria-pressed')).toBe('true');
    expect(button('Revelation').getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelector('ul[aria-label="Hadith"]')).not.toBeNull();
    const remove = container.querySelector<HTMLAnchorElement>('a[aria-label^="Remove"]');
    expect(remove?.getAttribute('href')).toContain('bands=hadith');
    const list = container.querySelector<HTMLAnchorElement>('a[href*="view=list"]');
    expect(list?.getAttribute('href')).toContain('bands=hadith');
  });

  it('lists the passages of the event in the pane, from its own page', async () => {
    await mount();
    await click(dot(ALI, BADR));
    expect(passageLinks(pane())).toContain(hrefs.passage(1, id(70)));
  });

  it('lists in the reading line’s panel the passages whose event could fall in its window', async () => {
    layOut();
    await mount();
    await jump('badr');
    const text = panel()?.textContent ?? '';
    expect(text).toContain('Passages revealed or said');
    // Revealed during Badr, and placed in the Medinan phase, which Badr is in. The hadith said at
    // the Hijra is not: the Hijra is before Badr, so it cannot fall in Badr's window.
    expect(passageLinks(panel())).toEqual([hrefs.passage(1, id(70)), hrefs.passage(1, id(72))]);
    expect(text).toContain('8:9 · The Battle of Badr');
    expect(text).toContain('62:9 · Medinan phase');
    // A verse revealed during an event the release cannot place is not listed, nor is an "about" link.
    expect(text).not.toContain('8:1-4');
    expect(text).not.toContain('Bukhari 1');
  });
});
