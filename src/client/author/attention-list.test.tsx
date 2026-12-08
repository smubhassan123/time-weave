// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AttentionItem, AttentionKind } from '@/shared/model';
import { strings } from '@/shared/strings';

import { AttentionList } from './attention-list';
import { ATTENTION } from './testing/overview';

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const text = strings.author.workspace.attention;

let container: HTMLElement | null = null;
let root: Root | null = null;

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
});

/** `count` rows of `kind`, titled `<kind> n`. */
function rows(kind: AttentionKind, count: number): AttentionItem[] {
  const base = ATTENTION.find((item) => item.kind === kind);
  if (base === undefined) {
    throw new Error(`no ${kind} fixture`);
  }
  return Array.from({ length: count }, (_, n) => ({ ...base, title: `${kind} ${String(n + 1)}` }));
}

function render(items: readonly AttentionItem[]): HTMLElement {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root?.render(<AttentionList items={items} clashesUnknown={false} />);
  });
  return container;
}

const filterButtons = (view: HTMLElement) => [
  ...view.querySelectorAll<HTMLButtonElement>('[role="group"] button'),
];
const labels = (view: HTMLElement) => filterButtons(view).map((button) => button.textContent);
const titles = (view: HTMLElement) =>
  [...view.querySelectorAll('li > span:nth-child(2) > span:first-child')].map(
    (title) => title.textContent,
  );
const press = (button: HTMLButtonElement | undefined) => {
  act(() => {
    button?.click();
  });
};

const MIXED = [...rows('clash', 2), ...rows('draft_link', 1), ...rows('name_as_text', 3)];

describe('the attention filter', () => {
  it('has All and a button per kind present, each with its count, in the list order', () => {
    expect(labels(render(MIXED))).toEqual([
      'All (6)',
      'Clash (2)',
      'Draft link (1)',
      'Plain name (3)',
    ]);
  });

  it('shows only the rows of a kind while its button is pressed, and all again on All', () => {
    const view = render(MIXED);
    const [all, clash, , plain] = filterButtons(view);
    expect(titles(view)).toHaveLength(6);
    expect(all?.getAttribute('aria-pressed')).toBe('true');

    press(plain);
    expect(titles(view)).toEqual(['name_as_text 1', 'name_as_text 2', 'name_as_text 3']);
    expect(plain?.getAttribute('aria-pressed')).toBe('true');
    expect(all?.getAttribute('aria-pressed')).toBe('false');

    press(clash);
    expect(titles(view)).toEqual(['clash 1', 'clash 2']);
    expect(plain?.getAttribute('aria-pressed')).toBe('false');

    press(all);
    expect(titles(view)).toHaveLength(6);
    expect(all?.getAttribute('aria-pressed')).toBe('true');
  });

  it('gives blocking kinds the solid chip and quiet kinds the dashed one', () => {
    const [, clash, , plain] = filterButtons(render(MIXED));
    expect(clash?.className).not.toContain('Quiet');
    expect(plain?.className).toContain('Quiet');
  });

  it('has no filter row with one kind or none', () => {
    expect(filterButtons(render(rows('clash', 3)))).toEqual([]);
    expect(render([]).textContent).toContain(text.empty);
    expect(filterButtons(render([]))).toEqual([]);
  });

  it('shows everything again when the chosen kind has left the list', () => {
    const view = render(MIXED);
    press(filterButtons(view)[1]);
    act(() => {
      root?.render(<AttentionList items={rows('draft_link', 1)} clashesUnknown={false} />);
    });
    expect(titles(view)).toEqual(['draft_link 1']);
  });
});
