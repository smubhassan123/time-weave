// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { strings } from '@/shared/strings';

import { PublicShell } from './public-shell';

const pathname = vi.hoisted(() => ({ current: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

function render(path: string): HTMLElement {
  pathname.current = path;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root?.render(
      <PublicShell header={<header>Header</header>} footer={<footer>Footer</footer>}>
        Page
      </PublicShell>,
    );
  });
  return container;
}

const tabs = (page: HTMLElement) => page.querySelector(`nav[aria-label="${strings.nav.label}"]`);

describe('the public shell’s tab bar', () => {
  it('is on the ordinary pages', () => {
    expect(tabs(render('/lives'))).not.toBeNull();
  });

  it('is left out where a reading bar takes its place on a phone, and the header stays on reader v2', () => {
    for (const path of ['/r/1/lives/a/read/b', '/r/1/paths/a/read/2']) {
      expect(tabs(render(path))).toBeNull();
      act(() => {
        root?.unmount();
      });
      container?.remove();
    }
    for (const path of ['/r/1/v2/lives/a/read/b', '/author/preview/v2/lives/a/read/b']) {
      const page = render(path);
      expect(tabs(page)).toBeNull();
      expect(page.querySelector('header')?.textContent).toBe('Header');
      expect(page.querySelector('footer')?.textContent).toBe('Footer');
      act(() => {
        root?.unmount();
      });
      container?.remove();
    }
  });
});
