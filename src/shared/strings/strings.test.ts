import { describe, expect, it } from 'vitest';

import { en as strings } from './en';

/** Every string of a nested strings object, with the path it is at. */
function textsOf(value: unknown, path: string): [string, string][] {
  if (typeof value === 'string') {
    return [[path, value]];
  }
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, child]) => textsOf(child, `${path}.${key}`));
  }
  return [];
}

describe('the name of the app', () => {
  it('is Siyar', () => {
    expect(strings.appName).toBe('Siyar');
    expect(strings.home.how.heading).toBe('How Siyar works');
  });

  it('is never written as Time Weave in any string a page shows', () => {
    const texts = textsOf(strings, 'strings');
    expect(texts.length).toBeGreaterThan(1000);
    const old = texts.filter(([, text]) => /time\s*weave/i.test(text)).map(([path]) => path);
    expect(old).toEqual([]);
  });
});
