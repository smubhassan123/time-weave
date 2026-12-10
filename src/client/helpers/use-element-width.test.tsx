// @vitest-environment jsdom
import { act, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useElementWidth } from './use-element-width';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Width() {
  const ref = useRef<HTMLDivElement>(null);
  const width = useElementWidth(ref, 1280);
  return (
    <div ref={ref} data-width={width}>
      {width}
    </div>
  );
}

let size = 700;
let notify: (() => void) | null = null;
const disconnect = vi.fn();

afterEach(() => {
  vi.unstubAllGlobals();
  disconnect.mockClear();
  notify = null;
});

function mount() {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => size,
  });
  const container = document.createElement('div');
  const root = createRoot(container);
  act(() => {
    root.render(<Width />);
  });
  return { container, root };
}

describe('useElementWidth', () => {
  it('measures the element once it is in the page, and again when the window is resized', () => {
    const { container, root } = mount();
    expect(container.textContent).toBe('700');
    size = 900;
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(container.textContent).toBe('900');
    act(() => {
      root.unmount();
    });
  });

  it('measures again when the element changes size without the window changing, and stops watching when it goes', () => {
    size = 700;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          notify = callback;
        }
        observe = vi.fn();
        disconnect = disconnect;
      },
    );
    const { container, root } = mount();
    size = 450;
    act(() => {
      notify?.();
    });
    expect(container.textContent).toBe('450');
    act(() => {
      root.unmount();
    });
    expect(disconnect).toHaveBeenCalled();
  });
});
