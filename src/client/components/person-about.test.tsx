// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { strings } from '@/shared/strings';

import { ABOUT_LINES, PersonAbout } from './person-about';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LINE = 33;
let container: HTMLElement | null = null;
let root: Root | null = null;

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
  vi.restoreAllMocks();
});

/** The About on a screen where the text is `lines` lines tall (jsdom lays nothing out). */
function render(lines: number): HTMLElement {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(lines * LINE);
  vi.spyOn(window, 'getComputedStyle').mockReturnValue({
    lineHeight: `${String(LINE)}px`,
  } as CSSStyleDeclaration);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root?.render(<PersonAbout html={'<p dir="auto">Tall and lean.</p>'} />);
  });
  return container;
}

const button = (page: HTMLElement) => page.querySelector('button');
const folded = (page: HTMLElement) => page.querySelector<HTMLElement>('[style*="max-height"]');

describe('the About folded after four lines', () => {
  it('folds an About longer than four lines, with "Read in full" to open it and "Show less" to fold it', () => {
    const page = render(ABOUT_LINES + 3);
    expect(folded(page)?.style.maxHeight).toBe(`${String(LINE * ABOUT_LINES)}px`);
    expect(button(page)?.textContent).toBe(strings.person.about.readInFull);
    expect(button(page)?.getAttribute('aria-expanded')).toBe('false');
    act(() => {
      button(page)?.click();
    });
    expect(folded(page)).toBeNull();
    expect(button(page)?.textContent).toBe(strings.person.about.showLess);
    expect(button(page)?.getAttribute('aria-expanded')).toBe('true');
    // The text was there the whole time.
    expect(page.textContent).toContain('Tall and lean.');
    act(() => {
      button(page)?.click();
    });
    expect(folded(page)).not.toBeNull();
  });

  it('leaves an About of four lines or fewer whole, with no button', () => {
    const page = render(ABOUT_LINES);
    expect(folded(page)).toBeNull();
    expect(button(page)).toBeNull();
  });
});
