import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { strings } from '@/shared/strings';

import { SiteHeader } from './site-header';
import { SiyarMark } from './siyar-mark';
import styles from './siyar-mark.module.css';

describe('SiyarMark', () => {
  const html = renderToStaticMarkup(<SiyarMark />);

  it('draws three threads that meet at a gilt dot, in a 96 by 96 box', () => {
    expect(html).toContain('viewBox="0 0 96 96"');
    expect(html).toContain(
      `<path d="M6 22 C30 22 34 48 48 48 C62 48 66 22 90 22" class="${String(styles.thread1)}"`,
    );
    expect(html).toContain(`<path d="M6 48 H90" class="${String(styles.thread2)}"`);
    expect(html).toContain(
      `<path d="M6 74 C30 74 34 48 48 48 C62 48 66 74 90 74" class="${String(styles.thread3)}"`,
    );
    expect(html).toContain(`<circle cx="48" cy="48" r="7" class="${String(styles.dot)}"`);
  });

  it('is hidden from readers, because the name beside it says the same', () => {
    expect(html).toMatch(/^<svg [^>]*aria-hidden="true"/);
  });
});

describe('the site header', () => {
  it('shows the mark before the name, inside the link home', () => {
    const header = renderToStaticMarkup(<SiteHeader />);
    const mark = header.indexOf('viewBox="0 0 96 96"');
    expect(mark).toBeGreaterThan(header.indexOf('<a '));
    expect(mark).toBeLessThan(header.indexOf(strings.appName));
  });
});
