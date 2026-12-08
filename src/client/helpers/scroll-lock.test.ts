// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';

import { lockScroll } from './scroll-lock';

afterEach(() => {
  document.documentElement.removeAttribute('style');
});

describe('lockScroll', () => {
  it('stops the page scrolling and lets it again', () => {
    const unlock = lockScroll();
    expect(document.documentElement.style.overflow).toBe('hidden');
    unlock();
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('keeps the page still until the last of several locks is released', () => {
    const first = lockScroll();
    const second = lockScroll();
    first();
    expect(document.documentElement.style.overflow).toBe('hidden');
    second();
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('puts back the overflow the page had of its own', () => {
    document.documentElement.style.overflow = 'scroll';
    const outer = lockScroll();
    const inner = lockScroll();
    inner();
    outer();
    expect(document.documentElement.style.overflow).toBe('scroll');
  });

  it('counts a release once, however often it is called', () => {
    const first = lockScroll();
    const second = lockScroll();
    first();
    first();
    expect(document.documentElement.style.overflow).toBe('hidden');
    second();
    expect(document.documentElement.style.overflow).toBe('');
    expect(document.documentElement.hasAttribute('data-scroll-locks')).toBe(false);
  });

  it('locks the element it is given', () => {
    const page = document.createElement('div');
    const unlock = lockScroll(page);
    expect(page.style.overflow).toBe('hidden');
    expect(document.documentElement.style.overflow).toBe('');
    unlock();
    expect(page.style.overflow).toBe('');
  });
});
