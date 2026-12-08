import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { LoadingArea, LoadingPage, LoadingReading, LoadingWeave, Spinner } from './loading';

const status = (html: string) => [...html.matchAll(/<span[^>]*role="status"[^>]*>/g)];

describe('the spinner', () => {
  it('is a polite status with its words for a screen reader, and the mark hidden from one', () => {
    const html = renderToStaticMarkup(<Spinner />);
    expect(html).toMatch(/role="status"/);
    expect(html).toMatch(/aria-live="polite"/);
    expect(html).toMatch(/<span class="visually-hidden">Loading…<\/span>/);
    expect(html).toMatch(/aria-hidden="true"/);
  });

  it('says what it is waiting for when told', () => {
    expect(renderToStaticMarkup(<Spinner label="Loading the story…" />)).toContain(
      '>Loading the story…<',
    );
  });
});

describe('the places it stands in', () => {
  it('keeps room for what is loading, with one spinner, whatever the place', () => {
    for (const place of [
      <LoadingArea key="area" />,
      <LoadingArea key="fill" fill label="Loading the page" />,
      <LoadingPage key="page" />,
      <LoadingReading key="reading" />,
      <LoadingWeave key="weave" />,
    ]) {
      expect(status(renderToStaticMarkup(place))).toHaveLength(1);
    }
  });
});

describe('the stylesheet', () => {
  const css = readFileSync(resolve(import.meta.dirname, 'loading.module.css'), 'utf8');

  it('stops the ring turning for readers who ask for less motion', () => {
    expect(css).toMatch(/animation:\s*turn[^;]*;/);
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*{\s*\.mark\s*{\s*animation:\s*none;/,
    );
  });

  it('takes its colours from the design tokens, so the dark palette applies', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).toMatch(/var\(--rule\)/);
    expect(css).toMatch(/var\(--rubric\)/);
  });
});
