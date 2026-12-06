import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import PublicError from './(public)/error';
import GlobalError from './global-error';
import NotFound from './not-found';

const error = new Error('broken');
const reset = () => undefined;

/** The three ways on, by their hrefs. */
function expectWaysOn(html: string) {
  expect(html).toMatch(/href="\/"[^>]*>Home</);
  expect(html).toMatch(/href="\/lives"[^>]*>All lives</);
  expect(html).toMatch(/href="\/search"[^>]*>Search</);
}

describe('not found', () => {
  const html = renderToStaticMarkup(<NotFound />);

  it('says so in the site’s words, inside the public shell with its header and footer', () => {
    expect(html).toContain('This page could not be found');
    expect(html).toContain('<header');
    expect(html).toContain('<footer');
    expect(html).toContain('Siyar');
  });

  it('leads to Home, All lives and Search', () => {
    expectWaysOn(html.slice(html.indexOf('status-heading')));
  });
});

describe('an error in a public page', () => {
  const html = renderToStaticMarkup(<PublicError error={error} reset={reset} />);

  it('offers to try again and the same ways on', () => {
    expect(html).toContain('Something went wrong');
    expect(html).toContain('>Try again</button>');
    expectWaysOn(html);
  });
});

describe('an error in the root layout', () => {
  const html = renderToStaticMarkup(<GlobalError error={error} reset={reset} />);

  it('brings its own document, with no stylesheet, and the same ways on', () => {
    expect(html).toMatch(/^<html lang="en">.*<body/);
    expect(html).not.toContain('<link');
    expect(html).toContain('Something went wrong');
    expect(html).toContain('>Try again</button>');
    expectWaysOn(html);
  });
});
