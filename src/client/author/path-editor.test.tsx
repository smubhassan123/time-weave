// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authorApi } from '@/client/api/author-api';
import { installLayoutStubs } from '@/client/components/rich-text-editor/testing/dom-stubs';
import { strings } from '@/shared/strings';

import { AuthorCheckProvider } from './author-check';
import { PathEditor } from './path-editor';
import { CONSISTENT } from './testing/overview';
import {
  ALI_ID,
  BADR_ID,
  PATH_ID,
  STEP_1,
  STEP_2,
  STEP_3,
  pathOptions,
  savedPath,
} from './testing/paths';

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/author/paths' }));
vi.mock('@/client/api/author-api', () => ({
  authorApi: {
    check: vi.fn(),
    pathTiming: vi.fn(),
    saveEdit: vi.fn(),
    saveWorkingCopy: vi.fn(() => Promise.resolve({ ok: true, data: { updatedAt: 'now' } })),
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const text = strings.author.path.editor;
const slugText = strings.author.slugField;

let container: HTMLElement;
let root: Root;

const saved = (revision: number) => ({
  ok: true,
  data: {
    edit: {
      editId: '00000000-0000-4000-8000-0000000000ee',
      changedRecords: [{ type: 'reading_path', id: PATH_ID, change: 'revised', revision }],
      readinessChanges: [],
    },
    check: CONSISTENT,
  },
});

async function mount(props: Parameters<typeof PathEditor>[0]) {
  await act(async () => {
    root.render(
      <AuthorCheckProvider>
        <PathEditor {...props} />
      </AuthorCheckProvider>,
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

const inputLabelled = (label: string) =>
  [...container.querySelectorAll('input')].find(
    (candidate) => container.querySelector(`label[for="${candidate.id}"]`)?.textContent === label,
  );

function addressField(): HTMLInputElement {
  const input = inputLabelled(slugText.label);
  if (input === undefined) {
    throw new Error('no address field');
  }
  return input;
}

async function type(label: string, value: string) {
  const input = inputLabelled(label);
  if (input === undefined) {
    throw new Error(`no field ${label}`);
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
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

beforeEach(() => {
  installLayoutStubs();
  vi.mocked(authorApi.check).mockResolvedValue({ ok: true, data: CONSISTENT });
  vi.mocked(authorApi.pathTiming).mockResolvedValue({
    ok: true,
    data: { status: 'unavailable', reason: 'validation' },
  });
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

describe('the reading path editor for a new path', () => {
  it('starts as a draft that is not saved, with no steps, and no archive', async () => {
    await mount({ data: null, options: pathOptions() });
    expect(container.querySelector('h1')?.textContent).toBe(text.newTitle);
    expect(container.textContent).toContain(text.notSaved);
    expect(container.textContent).toContain(text.readiness.newNote);
    expect(container.textContent).toContain(text.steps.empty);
    expect(container.textContent).not.toContain(text.aside.archive.open);
    expect(container.textContent).toContain(text.aside.order.body);
  });

  it('asks for a title, and creates the path with its steps in one edit, then opens it', async () => {
    vi.mocked(authorApi.saveEdit).mockResolvedValue(saved(1) as never);
    await mount({ data: null, options: pathOptions() });
    await click(button(text.save));
    expect(authorApi.saveEdit).not.toHaveBeenCalled();
    expect(container.textContent).toContain(text.errors.title);

    await type(text.about.name, 'The road to Badr');
    expect(addressField().value).toMatch(/^the-road-to-badr-/);
    expect(addressField().readOnly).toBe(false);
    await click(button(text.add.event));
    await pick(text.add.eventLabel, BADR_ID);
    await click(button(text.add.addButton));
    await click(button(text.save));
    expect(authorApi.saveEdit).toHaveBeenCalledTimes(1);
    const edit = vi.mocked(authorApi.saveEdit).mock.calls[0]?.[0];
    expect(edit?.operations).toEqual([
      expect.objectContaining({
        op: 'save_reading_path',
        slug: expect.stringMatching(/^the-road-to-badr/) as string,
        items: [expect.objectContaining({ eventId: BADR_ID, endpoint: null, position: 0 })],
      }),
    ]);
    expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/author\/paths\/.+/));
  });

  it('creates the path with the address the author typed, and refuses one that is not a slug', async () => {
    await mount({ data: null, options: pathOptions() });
    await type(text.about.name, 'The road to Badr');
    await type(slugText.label, 'Not A Slug');
    await click(button(text.save));
    expect(authorApi.saveEdit).not.toHaveBeenCalled();
    expect(container.textContent).toContain(slugText.error);

    await type(slugText.label, 'badr-road');
    await click(button(text.save));
    const edit = vi.mocked(authorApi.saveEdit).mock.calls[0]?.[0];
    expect(edit?.operations).toEqual([expect.objectContaining({ slug: 'badr-road' })]);
  });
});

describe('the reading path editor for a saved path', () => {
  it('shows the path, its readiness, its steps, whose eyes, and the archive', async () => {
    await mount({ data: savedPath(), options: pathOptions() });
    expect(container.querySelector('h1')?.textContent).toBe('The road to Badr');
    expect(container.textContent).toContain(text.saved);
    expect(addressField()).toMatchObject({ value: 'the-road-to-badr', readOnly: true });
    expect(container.textContent).toContain(strings.author.readiness.markReady);
    expect(container.textContent).toContain(
      'At The Hijra, readers of this path see ʿAlī’s part first.',
    );
    expect(container.querySelectorAll('ol > li')).toHaveLength(3);
    expect(button(text.aside.archive.open).disabled).toBe(false);
  });

  it('saves a new order as the whole path, each step keeping its id, and no timing rule', async () => {
    vi.mocked(authorApi.saveEdit).mockResolvedValue(saved(3) as never);
    await mount({ data: savedPath(), options: pathOptions() });
    await click(button('Move step 3 up'));
    expect(container.textContent).toContain(text.unsaved);
    expect(button(text.aside.archive.open).disabled).toBe(true);
    await click(button(text.save));
    const edit = vi.mocked(authorApi.saveEdit).mock.calls[0]?.[0];
    expect(edit?.operations.map((op) => op.op)).toEqual(['save_reading_path']);
    const [op] = edit?.operations ?? [];
    if (op?.op !== 'save_reading_path') {
      throw new Error('expected a save');
    }
    expect(op.items.map((item) => item.position)).toEqual([0, 1, 2]);
    expect(op.items.map((item) => item.itemId)).toEqual([STEP_1, STEP_3, STEP_2]);
    expect(container.textContent).toContain(text.saved);
    // A saved path stays where it is.
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('marks it ready, which is saved with the next save', async () => {
    vi.mocked(authorApi.saveEdit).mockResolvedValue(saved(2) as never);
    await mount({ data: savedPath(), options: pathOptions() });
    await click(button(strings.author.readiness.markReady));
    await click(button(text.save));
    expect(vi.mocked(authorApi.saveEdit).mock.calls[0]?.[0].operations).toEqual([
      { op: 'set_readiness', type: 'reading_path', id: PATH_ID, readiness: 'ready' },
    ]);
  });

  it('shows an open step as readers will see it, as the step’s perspective over the path’s', async () => {
    await mount({ data: savedPath(), options: pathOptions() });
    expect(container.textContent).toContain(text.aside.preview.empty);
    await click(button('Edit step 1'));
    expect(container.textContent).toContain('Step 1 as readers will see it');
    expect(container.textContent).toContain('Read as ʿAlī');
    expect(container.textContent).toContain('ʿAlī’s part · Stayed behind');
    await click(button('Close step 1'));
    // Step 2 is read as Abū Bakr, who is not in Badr.
    await click(button('Edit step 2'));
    expect(container.textContent).toContain('Read as Abū Bakr');
    expect(container.textContent).toContain('Abū Bakr is not in this event');
  });

  it('archives a saved path that has nothing unsaved, and leaves for the list', async () => {
    vi.mocked(authorApi.saveEdit).mockResolvedValue(saved(2) as never);
    await mount({ data: savedPath(), options: pathOptions() });
    await click(button(text.aside.archive.open));
    await click(button(text.aside.archive.confirm));
    expect(vi.mocked(authorApi.saveEdit).mock.calls[0]?.[0].operations).toEqual([
      { op: 'archive', type: 'reading_path', id: PATH_ID },
    ]);
    expect(router.push).toHaveBeenCalledWith('/author/paths');
  });

  it('chooses the path’s perspective, which only the author’s choice sets', async () => {
    await mount({
      data: savedPath({ version: { title: 'A', summary: null, perspectiveEntityId: null } }),
      options: pathOptions(),
    });
    expect(container.textContent).toContain(text.perspective.noneNote);
    expect(button(text.add.lifespanNone).disabled).toBe(true);
    expect(container.textContent).not.toContain(BADR_ID);
    expect(container.textContent).not.toContain(ALI_ID);
  });
});
