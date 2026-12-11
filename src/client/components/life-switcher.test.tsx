// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { LifeListItem } from './life-list';
import { LifeSwitcher } from './life-switcher';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const life = (id: string, name: string, arabic?: string): LifeListItem => ({
  id,
  name,
  arabic,
  honorific: undefined,
  entityType: 'person' as const,
  honorificKey: null,
  avatarKey: null,
  events: 4,
  lifespan: null,
  aliases: [],
});
const LIVES = [
  life('a1', 'Abu Bakr', 'أبو بكر'),
  life('a2', 'ʿUmar'),
  life('a3', 'ʿAlī'),
  ...Array.from({ length: 12 }, (_, n) => life(`b${String(n)}`, `Companion ${String(n)}`)),
];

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

function render(v2 = false): HTMLElement {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root?.render(
      <LifeSwitcher release={4} current={LIVES[0] ?? life('x', 'x')} lives={LIVES} v2={v2} />,
    );
  });
  return container;
}

const linkTexts = (page: HTMLElement) =>
  [...page.querySelectorAll('li a')].map((link) => link.textContent);

describe('the life switcher', () => {
  it('is a button with the life being read, and offers the other lives, a few before anything is typed', () => {
    const page = render();
    expect(page.querySelector('button')?.textContent).toContain('Abu Bakr');
    const links = [...page.querySelectorAll('li a')];
    // Eight to start with, never the life being read.
    expect(links).toHaveLength(8);
    expect(linkTexts(page).join(' ')).not.toContain('Abu Bakr');
    expect(links[0]?.getAttribute('href')).toBe('/r/4/lives/a2/read');
  });

  it('keeps one height, whatever the results', () => {
    expect(render().querySelector('dialog')?.className).toContain('fixed');
  });

  it('opens the life chosen in reader v2 when it is the v2 breadcrumb’s', () => {
    const page = render(true);
    expect(page.querySelector('li a')?.getAttribute('href')).toBe('/r/4/v2/lives/a2/read');
    expect(page.querySelector('button')?.textContent).toContain('Abu Bakr');
  });

  it('finds a life by what is typed, among every life and not only the first few', () => {
    const page = render();
    const box = page.querySelector('input');
    act(() => {
      if (box !== null) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
          box,
          'companion 11',
        );
        box.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    expect(linkTexts(page)).toHaveLength(1);
    expect(linkTexts(page)[0]).toContain('Companion 11');
  });
});
