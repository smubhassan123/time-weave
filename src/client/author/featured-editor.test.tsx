// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authorApi } from '@/client/api/author-api';
import { strings } from '@/shared/strings';

import { AuthorCheckProvider } from './author-check';
import { FeaturedEditor } from './featured-editor';
import { CONSISTENT } from './testing/overview';
import {
  ABU_BAKR_ID,
  ALI_ID,
  COMPARISON_ID,
  closed,
  pathOptions,
  savedComparison,
} from './testing/paths';

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/author/featured',
}));
vi.mock('@/client/api/author-api', () => ({
  authorApi: { check: vi.fn(), saveEdit: vi.fn() },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const text = strings.author.featured.editor;
const slugText = strings.author.slugField;

let container: HTMLElement;
let root: Root;

const entities = pathOptions().entities.map(({ id, entityType, readiness, displayName }) => ({
  id,
  entityType,
  readiness,
  displayName,
}));

const saved = {
  ok: true,
  data: {
    edit: { editId: COMPARISON_ID, changedRecords: [], readinessChanges: [] },
    check: CONSISTENT,
  },
};

async function mount(props: Parameters<typeof FeaturedEditor>[0]) {
  await act(async () => {
    root.render(
      <AuthorCheckProvider>
        <FeaturedEditor {...props} />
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

const labelled = (tag: string, label: string): HTMLElement => {
  const found = [...container.querySelectorAll<HTMLElement>(tag)].find(
    (candidate) => container.querySelector(`label[for="${candidate.id}"]`)?.textContent === label,
  );
  if (found === undefined) {
    throw new Error(`no ${tag} ${label}`);
  }
  return found;
};

async function type(label: string, value: string) {
  const input = labelled('input', label) as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
  });
}

async function pick(label: string, value: string) {
  const select = labelled('select', label) as HTMLSelectElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await Promise.resolve();
  });
}

const sentEdit = () => vi.mocked(authorApi.saveEdit).mock.calls[0]?.[0];

beforeEach(() => {
  vi.mocked(authorApi.check).mockResolvedValue({ ok: true, data: CONSISTENT });
  vi.mocked(authorApi.saveEdit).mockResolvedValue(saved as never);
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

describe('the featured comparison editor for a new comparison', () => {
  it('starts as a draft with an address field, no lives, and both calendars ticked', async () => {
    await mount({ data: null, entities });
    expect(container.querySelector('h1')?.textContent).toBe(text.newTitle);
    expect(container.textContent).toContain(text.lives.empty);
    expect(container.textContent).toContain(slugText.newNote);
    expect(container.textContent).toContain(text.window.none);
    const ticks = [...container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    expect(ticks.map((tick) => tick.checked)).toEqual([true, true]);
    expect(container.textContent).not.toContain(text.aside.archive.open);
  });

  it('refuses a comparison with no title or lives, and says what to fix', async () => {
    await mount({ data: null, entities });
    await click(button(text.save));
    expect(authorApi.saveEdit).not.toHaveBeenCalled();
    expect(container.textContent).toContain(text.errors.title);
    expect(container.textContent).toContain(text.errors.lives);
  });

  it('creates it with its address, the lives in the order chosen, and the mode', async () => {
    await mount({ data: null, entities });
    await type(text.about.title, 'Two companions');
    await type(slugText.label, 'two-companions');
    await pick(text.lives.add, ABU_BAKR_ID);
    await click(button(text.lives.addButton));
    await pick(text.lives.add, ALI_ID);
    await click(button(text.lives.addButton));
    await click(button('Move ʿAlī up'));
    await click(button(text.mode.merged));
    await click(button(text.save));
    expect(sentEdit()?.operations).toEqual([
      expect.objectContaining({
        op: 'save_featured_comparison',
        slug: 'two-companions',
        version: expect.objectContaining({
          entityIds: [ALI_ID, ABU_BAKR_ID],
          mode: 'merged',
          viewWindow: null,
        }) as object,
      }),
    ]);
    expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/author\/featured\/.+/));
  });

  it('offers a life once, and takes one away', async () => {
    await mount({ data: null, entities });
    await pick(text.lives.add, ALI_ID);
    await click(button(text.lives.addButton));
    expect([...container.querySelectorAll('option')].map((option) => option.textContent)).toEqual([
      text.lives.choose,
      'Abū Bakr',
    ]);
    await click(button('Remove ʿAlī'));
    expect(container.textContent).toContain(text.lives.empty);
  });

  it('needs at least one calendar', async () => {
    await mount({ data: null, entities });
    const [hijri, ce] = [...container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    await click(hijri as HTMLElement);
    await click(ce as HTMLElement);
    await click(button(text.save));
    expect(container.textContent).toContain(text.errors.calendars);
  });
});

describe('the featured comparison editor for a saved comparison', () => {
  it('shows it with its address read-only, and archives it when nothing is unsaved', async () => {
    await mount({ data: savedComparison(), entities });
    expect(container.querySelector('h1')?.textContent).toBe('Two companions');
    expect(container.textContent).toContain(slugText.savedNote);
    expect(container.textContent).not.toContain(slugText.newNote);
    expect(button(text.aside.archive.open).disabled).toBe(false);
    await click(button(text.aside.archive.open));
    await click(button(text.aside.archive.confirm));
    expect(sentEdit()?.operations).toEqual([
      { op: 'archive', type: 'featured_comparison', id: COMPARISON_ID },
    ]);
    expect(router.push).toHaveBeenCalledWith('/author/paths');
  });

  it('keeps a stored window as it is, and can let the weave choose instead', async () => {
    await mount({
      data: savedComparison({
        version: {
          ...savedComparison().version,
          viewWindow: closed('-42538000000', '-42475000000'),
        },
      }),
      entities,
    });
    expect(container.textContent).toContain(text.window.kept);
    expect(container.textContent).toContain('CE');
    await click(button(text.window.clear));
    expect(container.textContent).toContain(text.window.none);
    await click(button(text.save));
    expect(sentEdit()?.operations).toEqual([
      expect.objectContaining({ version: expect.objectContaining({ viewWindow: null }) as object }),
    ]);
  });

  it('asks for a window as dates, and refuses one that is not a date', async () => {
    await mount({ data: savedComparison(), entities });
    await click(button(text.window.choose));
    expect(container.textContent).toContain(text.window.note);
    await click(button(text.save));
    expect(authorApi.saveEdit).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('sets readiness on its own', async () => {
    await mount({ data: savedComparison(), entities });
    await click(button(strings.author.readiness.markReady));
    await click(button(text.save));
    expect(sentEdit()?.operations).toEqual([
      { op: 'set_readiness', type: 'featured_comparison', id: COMPARISON_ID, readiness: 'ready' },
    ]);
  });
});
