import { describe, expect, it } from 'vitest';

import { fillTemplate } from './fill-template';

describe('fillTemplate', () => {
  it('fills every hole, in any order, more than once', () => {
    expect(fillTemplate('{n} of {total} ({n})', { total: 46, n: 18 })).toBe('18 of 46 (18)');
  });

  it('leaves a hole with no value as it is, and text without holes alone', () => {
    expect(fillTemplate('{a} and {b}', { a: 'x' })).toBe('x and {b}');
    expect(fillTemplate('no holes', { a: 'x' })).toBe('no holes');
  });

  it('does not read a value as a template', () => {
    expect(fillTemplate('{a}', { a: '{b}', b: 'x' })).toBe('{b}');
  });
});
