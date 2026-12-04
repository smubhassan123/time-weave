// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installLayoutStubs } from '@/client/components/rich-text-editor/testing/dom-stubs';
import { strings } from '@/shared/strings';

import { formOfPath } from './path-form';
import type { StepDraft } from './path-form';
import { PathStepsSection } from './path-steps-section';
import {
  ABU_BAKR_ID,
  ALI_ID,
  ALI_LIFE_ID,
  BADR_ID,
  HIJRA_ID,
  STEP_1,
  STEP_2,
  STEP_3,
  UHUD_ID,
  pathOptions,
  savedPath,
  timingOf,
} from './testing/paths';
import type { PathTimingState } from './use-path-timing';

vi.mock('@/client/api/author-api', () => ({
  authorApi: {
    saveWorkingCopy: vi.fn(() => Promise.resolve({ ok: true, data: { updatedAt: 'now' } })),
    saveEdit: vi.fn(),
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const text = strings.author.path.editor;

let container: HTMLElement;
let root: Root;
let steps: readonly StepDraft[];
let nextId: number;
let mounted = 0;

const world = pathOptions();

const ready: PathTimingState = {
  status: 'ready',
  timing: timingOf({
    [HIJRA_ID]: ['-42538000000', '-42538000000'],
    [BADR_ID]: ['-42475000000', '-42475000000'],
    [UHUD_ID]: ['-42444000000', '-42444000000'],
    [ALI_LIFE_ID]: ['-42600000000', '-42500000000'],
  }),
};

function Harness({
  initial,
  perspective,
  timing,
}: {
  readonly initial: readonly StepDraft[];
  readonly perspective: string | null;
  readonly timing: PathTimingState;
}) {
  const [current, setCurrent] = useState(initial);
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <PathStepsSection
      steps={current}
      world={world}
      pathPerspectiveId={perspective}
      timing={timing}
      openId={openId}
      newItemId={() => `00000000-0000-4000-8000-00000000ff0${String(nextId++)}`}
      noteFor={() => ({
        people: world.entities,
        events: world.events,
        sources: world.sources,
        fullScreenContext: { back: 'Back', subtitle: 'Path' },
        saved: null,
        revision: 2,
        restored: false,
        problem: null,
        onProblem: vi.fn(),
      })}
      onOpen={setOpenId}
      onChange={(next) => {
        steps = next;
        setCurrent(next);
      }}
    />
  );
}

async function mount(
  patch: {
    initial?: readonly StepDraft[];
    perspective?: string | null;
    timing?: PathTimingState;
  } = {},
) {
  const initial = patch.initial ?? formOfPath(savedPath()).steps;
  steps = initial;
  await act(async () => {
    root.render(
      <Harness
        key={mounted++}
        initial={initial}
        perspective={patch.perspective === undefined ? ALI_ID : patch.perspective}
        timing={patch.timing ?? ready}
      />,
    );
    await Promise.resolve();
  });
}

const button = (label: string | RegExp): HTMLButtonElement => {
  const found = [...container.querySelectorAll('button')].find((candidate) =>
    typeof label === 'string'
      ? (candidate.getAttribute('aria-label') ?? candidate.textContent) === label
      : label.test(candidate.getAttribute('aria-label') ?? candidate.textContent),
  );
  if (found === undefined) {
    throw new Error(`no button ${String(label)}`);
  }
  return found;
};

async function click(element: HTMLElement) {
  await act(async () => {
    element.click();
    await Promise.resolve();
  });
}

async function pick(label: string, value: string) {
  const select = [...container.querySelectorAll('select')].find(
    (candidate) => container.querySelector(`label[for="${candidate.id}"]`)?.textContent === label,
  );
  if (select === undefined) {
    throw new Error(`no select ${label}`);
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await Promise.resolve();
  });
}

async function drag(type: string, target: Element) {
  await act(async () => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', {
      value: { setData: vi.fn(), effectAllowed: 'none' },
    });
    target.dispatchEvent(event);
    await Promise.resolve();
  });
}

function nth<T>(list: readonly T[], index: number): T {
  const found = list[index];
  if (found === undefined) {
    throw new Error(`no item ${String(index)}`);
  }
  return found;
}

const titles = () =>
  [...container.querySelectorAll('li > div > div > span:first-child')].map(
    (element) => element.textContent,
  );
const order = () => steps.map((step) => step.itemId);

beforeEach(() => {
  installLayoutStubs();
  nextId = 0;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.clearAllMocks();
});

describe('the steps of a path', () => {
  it('lists each step with its number, title, dates and whose eyes, and an Arabic title apart', async () => {
    await mount();
    const html = container.innerHTML;
    expect(html).toContain('Step 1');
    expect(html).toContain('The Hijra');
    expect(html).toContain('Birth of ʿAlī');
    expect(html).toContain('as Abū Bakr');
    expect(html).toContain('It begins here.');
    expect(container.querySelectorAll('.date').length).toBe(3);
    // Arabic is bidi-isolated.
    expect(container.querySelector('bdi[lang="ar"]')?.textContent).toBe('غزوة بدر');
    expect(titles()).toHaveLength(3);
  });

  it('says nothing about earlier-in-time for steps in the order they happened, and says so when not', async () => {
    await mount({
      initial: formOfPath(savedPath()).steps.slice(0, 2),
    });
    expect(container.textContent).not.toContain('Earlier in time');
    // Badr, then the Hijra: the Hijra came first.
    const [hijra, badr] = formOfPath(savedPath()).steps.slice(0, 2);
    if (hijra === undefined || badr === undefined) {
      throw new Error('expected steps');
    }
    await mount({ initial: [badr, hijra] });
    expect(container.textContent).toContain('Earlier in time than step 1');
  });

  it('shows no date and no note while the timing is read, and why when it cannot be', async () => {
    await mount({ timing: { status: 'loading', timing: new Map() } });
    expect(container.textContent).not.toContain(text.steps.noDate);
    expect(container.textContent).not.toContain(text.steps.timing.validation);
    await mount({ timing: { status: 'validation', timing: new Map() } });
    expect(container.textContent).toContain(text.steps.timing.validation);
    expect(container.textContent).not.toContain(text.steps.noDate);
    await mount({ timing: { status: 'ready', timing: new Map() } });
    expect(container.textContent).toContain(text.steps.noDate);
    expect(container.textContent).toContain(text.steps.timing.notReady);
  });
});

describe('arranging the steps', () => {
  it('moves a step down and up with the buttons, every step keeping its id', async () => {
    await mount();
    await click(button('Move step 1 down'));
    expect(order()).toEqual([STEP_2, STEP_1, STEP_3]);
    await click(button('Move step 3 up'));
    expect(order()).toEqual([STEP_2, STEP_3, STEP_1]);
  });

  it('cannot move the first step up or the last down', async () => {
    await mount();
    expect(button('Move step 1 up').disabled).toBe(true);
    expect(button('Move step 3 down').disabled).toBe(true);
  });

  it('moves a step dragged by its grip onto another', async () => {
    await mount();
    const grips = [...container.querySelectorAll('[draggable="true"]')];
    const rows = [...container.querySelectorAll('li')];
    await drag('dragstart', nth(grips, 2));
    await drag('dragover', nth(rows, 0));
    await drag('drop', nth(rows, 0));
    expect(order()).toEqual([STEP_3, STEP_1, STEP_2]);
  });

  it('removes a step', async () => {
    await mount();
    await click(button('Remove step 2'));
    expect(order()).toEqual([STEP_1, STEP_3]);
  });
});

describe('adding steps', () => {
  it('adds an event at the end with a new id and no note, and offers it once', async () => {
    await mount();
    await click(button(text.add.event));
    const offered = [...container.querySelectorAll('option')].map((option) => option.textContent);
    expect(offered).toContain('The Battle of Uḥud');
    expect(offered).not.toContain('The Hijra');
    await pick(text.add.eventLabel, UHUD_ID);
    await click(button(text.add.addButton));
    expect(steps).toHaveLength(4);
    expect(steps[3]).toEqual({
      itemId: '00000000-0000-4000-8000-00000000ff00',
      eventId: UHUD_ID,
      endpoint: null,
      perspectiveEntityId: null,
      note: null,
    });
    expect([...container.querySelectorAll('option')].map((o) => o.textContent)).not.toContain(
      'The Battle of Uḥud',
    );
  });

  it('adds a death of the perspective, and not a birth that is already there', async () => {
    await mount();
    await click(button(/Add ʿAlī’s birth or death/));
    expect(button('Birth of ʿAlī').disabled).toBe(true);
    await click(button('Death of ʿAlī'));
    expect(steps[3]).toMatchObject({ eventId: ALI_LIFE_ID, endpoint: 'end' });
    expect(button('Death of ʿAlī').disabled).toBe(true);
  });

  it('offers no birth, death or timeline without a perspective, and says why', async () => {
    await mount({ perspective: null });
    expect(button(text.add.lifespanNone).disabled).toBe(true);
    expect(button(text.add.fillNone).disabled).toBe(true);
    expect(container.textContent).toContain(text.add.lifespanNeed);
  });

  it('has no birth or death for a person with no lifespan on record', async () => {
    await mount({ perspective: ABU_BAKR_ID });
    expect(button(/birth or death/).disabled).toBe(true);
  });

  it('fills from the timeline at the end, earliest first, replacing nothing', async () => {
    const [first] = formOfPath(savedPath()).steps;
    await mount({ initial: first === undefined ? [] : [first], perspective: ABU_BAKR_ID });
    await click(button(/Fill from Abū Bakr’s timeline/));
    // The Hijra is already there; the only other event of Abū Bakr is Uḥud.
    expect(steps.map((step) => step.eventId)).toEqual([HIJRA_ID, UHUD_ID]);
    expect(steps[0]?.itemId).toBe(STEP_1);
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      'Added 1 event from their timeline, earliest first.',
    );
    await click(button(/Fill from Abū Bakr’s timeline/));
    expect(steps).toHaveLength(2);
    expect(container.querySelector('[role="status"]')?.textContent).toBe(text.add.fillEmpty);
  });
});

describe('editing a step', () => {
  it('opens its perspective and note, and keeps the path’s own as the first choice', async () => {
    await mount();
    await click(button('Edit step 1'));
    expect(container.textContent).toContain(text.steps.perspective);
    expect(container.querySelector('[role="textbox"]')).not.toBeNull();
    const own = [...container.querySelectorAll('option')].map((option) => option.textContent);
    expect(own).toContain('The path’s own (ʿAlī)');
    await pick(text.steps.perspective, ABU_BAKR_ID);
    expect(steps[0]?.perspectiveEntityId).toBe(ABU_BAKR_ID);
    await pick(text.steps.perspective, '');
    expect(steps[0]?.perspectiveEntityId).toBeNull();
    await click(button('Close step 1'));
    expect(container.querySelector('[role="textbox"]')).toBeNull();
  });
});
