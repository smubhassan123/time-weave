// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { strings } from '@/shared/strings';

import { BottomTabs, MORE_ITEMS } from './bottom-tabs';
import { polyfillDialog } from './testing/dialog';

const pathname = vi.hoisted(() => ({ current: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeAll(polyfillDialog);

let container: HTMLElement | null = null;
let root: Root | null = null;

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
  pathname.current = '/';
  document.documentElement.removeAttribute('style');
});

function render(path = '/'): HTMLElement {
  pathname.current = path;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root?.render(<BottomTabs />);
  });
  return container;
}

function moreTab(page: HTMLElement): HTMLButtonElement {
  const tab = [...page.querySelectorAll('nav button')].find(
    (button) => button.textContent === strings.nav.more,
  );
  if (!(tab instanceof HTMLButtonElement)) {
    throw new Error('no More tab');
  }
  return tab;
}

function openMore(page: HTMLElement): HTMLDialogElement {
  act(() => {
    moreTab(page).click();
  });
  const sheet = page.querySelector('dialog');
  if (sheet === null) {
    throw new Error('no sheet');
  }
  return sheet;
}

describe('BottomTabs', () => {
  it('has five tabs, the fifth More', () => {
    const page = render();
    const tabs = [...page.querySelectorAll('nav > a, nav > button')].map((tab) => tab.textContent);
    expect(tabs).toEqual(['Home', 'Read', 'Weave', 'Search', 'More']);
  });

  it('opens a sheet titled More with the six rows and their addresses', () => {
    const page = render();
    const sheet = openMore(page);
    expect(sheet.open).toBe(true);
    expect(sheet.querySelector('h2')?.textContent).toBe('More');
    const rows = [...sheet.querySelectorAll('li > a, li > button')].map((row) => [
      row.textContent,
      row.getAttribute('href'),
    ]);
    expect(rows).toEqual([
      ['Qur’an›', '/latest/quran'],
      ['Hadith collections›', '/latest/hadith'],
      ['How dates work›', '/how-dates-work'],
      ['Sources and method›', '/sources-and-method'],
      ['Privacy›', '/privacy'],
      ['Display settings›', null],
    ]);
    expect(MORE_ITEMS).toHaveLength(6);
  });

  it('closes the sheet when a link is followed', () => {
    const page = render();
    const sheet = openMore(page);
    // jsdom cannot navigate: the tap on the link is all this test needs.
    const stay = (event: Event) => {
      event.preventDefault();
    };
    document.addEventListener('click', stay);
    act(() => {
      sheet.querySelector<HTMLElement>('a[href="/privacy"]')?.click();
    });
    document.removeEventListener('click', stay);
    expect(sheet.open).toBe(false);
  });

  it('closes More and opens the display settings from its last row', () => {
    const page = render();
    const sheet = openMore(page);
    act(() => {
      sheet.querySelector<HTMLElement>('li:last-child > button')?.click();
    });
    expect(sheet.open).toBe(false);
    const settings = [...page.querySelectorAll('dialog')].find((dialog) => dialog.open);
    expect(settings?.querySelector('h2')?.textContent).toBe(strings.settings.title);
    expect(settings?.querySelectorAll('[role="radiogroup"]')).toHaveLength(5);
    expect(settings?.querySelectorAll('[aria-checked="true"]')).toHaveLength(5);
  });

  it('marks More as the current tab on the pages it lists, and no tab beside it', () => {
    for (const path of ['/latest/quran', '/r/1/quran/8', '/r/1/hadith', '/how-dates-work']) {
      const page = render(path);
      expect(moreTab(page).getAttribute('aria-current')).toBe('page');
      expect(page.querySelectorAll('nav [aria-current="page"]')).toHaveLength(1);
      act(() => {
        root?.unmount();
      });
      page.remove();
    }
  });

  it('does not mark More on the other tabs’ pages', () => {
    for (const path of ['/', '/lives', '/search', '/r/1/lives/x']) {
      const page = render(path);
      expect(moreTab(page).hasAttribute('aria-current')).toBe(false);
      act(() => {
        root?.unmount();
      });
      page.remove();
    }
  });
});
