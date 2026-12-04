// @vitest-environment jsdom
import { act, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useInertLinks } from './use-inert-links';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Preview() {
  const ref = useRef<HTMLDivElement>(null);
  useInertLinks(ref);
  return (
    <div ref={ref}>
      <a href="/somewhere">
        <span>a link</span>
      </a>
      <p>text</p>
    </div>
  );
}

let container: HTMLElement | null = null;

afterEach(() => {
  container?.remove();
  container = null;
});

function click(selector: string): boolean {
  const element = container?.querySelector(selector);
  if (!element) {
    throw new Error(`no ${selector}`);
  }
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  element.dispatchEvent(event);
  return event.defaultPrevented;
}

describe('links inside a preview', () => {
  it('lead nowhere, however deep in the link the click lands, and nothing else is stopped', () => {
    container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    act(() => {
      root.render(<Preview />);
    });
    expect(click('a')).toBe(true);
    expect(click('span')).toBe(true);
    expect(click('p')).toBe(false);
    act(() => {
      root.unmount();
    });
  });
});
