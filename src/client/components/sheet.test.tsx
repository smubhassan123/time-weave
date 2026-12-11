// @vitest-environment jsdom
import { act, useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { Sheet } from './sheet';
import { polyfillDialog } from './testing/dialog';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeAll(polyfillDialog);

let container: HTMLElement | null = null;
let root: Root | null = null;
const closed = vi.fn();

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
  closed.mockReset();
  document.documentElement.removeAttribute('style');
});

function Harness({ children, footer }: { children?: ReactNode; footer?: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <span id="state">{open ? 'open' : 'closed'}</span>
      <Sheet
        open={open}
        onClose={() => {
          closed();
          setOpen(false);
        }}
        title="Display settings"
        footer={footer}
      >
        {children ?? <p>Body</p>}
      </Sheet>
    </>
  );
}

function render(node: ReactNode = <Harness />): HTMLElement {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root?.render(node);
  });
  return container;
}

/** The first element of the page that matches, which the test needs to be there. */
function find(page: ParentNode, selector: string): HTMLElement {
  const found = page.querySelector<HTMLElement>(selector);
  if (found === null) {
    throw new Error(`nothing matches ${selector}`);
  }
  return found;
}
const dialog = (page: HTMLElement) => {
  const found = find(page, 'dialog');
  if (!(found instanceof HTMLDialogElement)) {
    throw new Error('not a dialog');
  }
  return found;
};
const state = (page: HTMLElement) => page.querySelector('#state')?.textContent;
const button = (page: HTMLElement, name: string) =>
  [...page.querySelectorAll('button')].find((candidate) => candidate.textContent === name);

describe('Sheet', () => {
  it('is a modal dialog named by its title, with a handle, a body and a footer', () => {
    const page = render(<Harness footer={<a href="/more">More</a>} />);
    const sheet = dialog(page);
    expect(sheet.hasAttribute('open')).toBe(true);
    expect(sheet.getAttribute('aria-labelledby')).toBe(page.querySelector('h2')?.id);
    expect(page.querySelector('h2')?.textContent).toBe('Display settings');
    expect(sheet.querySelector('[data-sheet-grip] [aria-hidden="true"]')).not.toBeNull();
    expect(sheet.textContent).toContain('Body');
    expect(sheet.querySelector('a[href="/more"]')?.parentElement?.className).toContain('footer');
    expect(button(page, 'Done')).toBeDefined();
    expect(button(page, 'Close')).toBeDefined();
  });

  it('lays its handle over a header of its own, unless the header is on the paper', () => {
    const grip = (paper: boolean) =>
      find(
        render(
          <Sheet open onClose={closed} title="Event" header={<p>Plate</p>} headerOnPaper={paper}>
            <p>Body</p>
          </Sheet>,
        ),
        '[data-sheet-grip]',
      );
    expect(grip(false).className).toContain('over');
    act(() => {
      root?.unmount();
    });
    container?.remove();
    expect(grip(true).className).not.toContain('over');
  });

  it('has a fixed height only when it is asked to', () => {
    const sheet = (fixedHeight: boolean) => (
      <Sheet open onClose={closed} title="Find" fixedHeight={fixedHeight}>
        <p>Body</p>
      </Sheet>
    );
    const page = render(sheet(true));
    expect(dialog(page).className).toContain('fixed');
    act(() => {
      root?.render(sheet(false));
    });
    expect(dialog(page).className).not.toContain('fixed');
  });

  it('has no footer when it is given none', () => {
    expect(dialog(render()).querySelector('[class*="footer"]')).toBeNull();
  });

  it('closes with Done and with Close', () => {
    for (const name of ['Done', 'Close']) {
      const page = render();
      act(() => {
        button(page, name)?.click();
      });
      expect(state(page)).toBe('closed');
      expect(dialog(page).hasAttribute('open')).toBe(false);
      act(() => {
        root?.unmount();
      });
      container?.remove();
    }
  });

  it('tells its owner when the browser closes it, as Escape does', () => {
    const page = render();
    act(() => {
      dialog(page).removeAttribute('open');
      dialog(page).dispatchEvent(new Event('close'));
    });
    expect(closed).toHaveBeenCalledTimes(1);
    expect(state(page)).toBe('closed');
  });

  it('closes on a tap on the dimmed page, and not on a tap inside it', () => {
    const page = render();
    const sheet = dialog(page);
    const tap = (target: Element) => {
      act(() => {
        target.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
        target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
    };
    tap(find(page, 'p'));
    expect(state(page)).toBe('open');
    tap(sheet);
    expect(state(page)).toBe('closed');
  });

  it('does not close when a press began inside and ended on the dimmed page', () => {
    const page = render();
    act(() => {
      page.querySelector('p')?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      dialog(page).dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(state(page)).toBe('open');
  });

  it('stops the page scrolling while it is open, and lets it again when it closes', () => {
    const page = render();
    expect(document.documentElement.style.overflow).toBe('hidden');
    act(() => {
      button(page, 'Done')?.click();
    });
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('keeps the page still until the last of two sheets, one inside the other, has closed', () => {
    const page = render(
      <Harness>
        <Harness />
      </Harness>,
    );
    const [outer, inner] = page.querySelectorAll('dialog');
    expect(document.documentElement.getAttribute('data-scroll-locks')).toBe('2');
    act(() => {
      inner?.close();
    });
    // The inner one's close does not close the outer one.
    expect(outer?.hasAttribute('open')).toBe(true);
    expect(document.documentElement.style.overflow).toBe('hidden');
    act(() => {
      outer?.close();
    });
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('opens when it is told to and closes when it is told to', () => {
    function Controlled({ open }: { open: boolean }) {
      return (
        <Sheet open={open} onClose={closed} title="Menu">
          <p>Body</p>
        </Sheet>
      );
    }
    const page = render(<Controlled open={false} />);
    expect(dialog(page).hasAttribute('open')).toBe(false);
    act(() => {
      root?.render(<Controlled open />);
    });
    expect(dialog(page).hasAttribute('open')).toBe(true);
    act(() => {
      root?.render(<Controlled open={false} />);
    });
    expect(dialog(page).hasAttribute('open')).toBe(false);
  });
});

describe('Sheet pulled down by a finger', () => {
  function touch(target: Element, type: string, y: number, at: number) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'touches', {
      value: type === 'touchend' ? [] : [{ clientY: y }],
    });
    Object.defineProperty(event, 'timeStamp', { value: at });
    act(() => {
      target.dispatchEvent(event);
    });
    return event;
  }
  const pull = (target: Element, from: number, to: number, ms: number) => {
    touch(target, 'touchstart', from, 0);
    const moved = touch(target, 'touchmove', to, ms);
    touch(target, 'touchend', to, ms + 10);
    return moved;
  };
  const sized = (sheet: HTMLElement) => {
    Object.defineProperty(sheet, 'offsetHeight', { value: 400, configurable: true });
  };

  it('follows the finger from the handle, and closes past a quarter of its height', () => {
    const page = render();
    sized(dialog(page));
    const handle = find(page, '[data-sheet-grip]');
    touch(handle, 'touchstart', 100, 0);
    const moved = touch(handle, 'touchmove', 230, 400);
    expect(moved.defaultPrevented).toBe(true);
    expect(dialog(page).style.transform).toBe('translateY(130px)');
    touch(handle, 'touchend', 230, 410);
    expect(state(page)).toBe('closed');
    expect(dialog(page).style.transform).toBe('');
  });

  it('springs back from a short, slow pull', () => {
    const page = render();
    sized(dialog(page));
    pull(find(page, '[data-sheet-grip]'), 100, 150, 600);
    expect(state(page)).toBe('open');
    expect(dialog(page).style.transform).toBe('');
    expect(dialog(page).hasAttribute('data-dragging')).toBe(false);
  });

  it('closes on a flick', () => {
    const page = render();
    sized(dialog(page));
    touch(find(page, '[data-sheet-grip]'), 'touchstart', 100, 0);
    touch(dialog(page), 'touchmove', 130, 20);
    touch(dialog(page), 'touchmove', 160, 40);
    touch(dialog(page), 'touchend', 160, 50);
    expect(state(page)).toBe('closed');
  });

  it('pulls from the body only when it is scrolled to the top', () => {
    const page = render();
    sized(dialog(page));
    const text = find(page, 'p');
    const body = text.parentElement ?? text;
    Object.defineProperty(body, 'scrollTop', { value: 40, configurable: true });
    expect(pull(text, 100, 300, 300).defaultPrevented).toBe(false);
    expect(state(page)).toBe('open');
    Object.defineProperty(body, 'scrollTop', { value: 0, configurable: true });
    expect(pull(text, 100, 300, 300).defaultPrevented).toBe(true);
    expect(state(page)).toBe('closed');
  });

  it('pulls from a list inside the body only when that list is scrolled to its top', () => {
    const page = render(
      <Sheet open onClose={closed} title="Find" fixedHeight>
        <ul>
          <li>Row</li>
        </ul>
      </Sheet>,
    );
    sized(dialog(page));
    const row = find(page, 'li');
    const list = find(page, 'ul');
    Object.defineProperty(list, 'scrollTop', { value: 40, configurable: true });
    expect(pull(row, 100, 300, 300).defaultPrevented).toBe(false);
    expect(dialog(page).hasAttribute('open')).toBe(true);
    Object.defineProperty(list, 'scrollTop', { value: 0, configurable: true });
    expect(pull(row, 100, 300, 300).defaultPrevented).toBe(true);
    expect(dialog(page).hasAttribute('open')).toBe(false);
  });

  it('leaves a thumb that moves up in the body to scroll it', () => {
    const page = render();
    sized(dialog(page));
    const text = find(page, 'p');
    expect(pull(text, 300, 100, 300).defaultPrevented).toBe(false);
    expect(dialog(page).style.transform).toBe('');
    expect(state(page)).toBe('open');
  });
});
