import { describe, expect, it } from 'vitest';

import { fillTemplate, plural } from './fill-template';

describe('fillTemplate', () => {
  it('fills every hole, numbers included', () => {
    expect(fillTemplate('{count} of {total}: {name}', { count: 2, total: 5, name: 'Badr' })).toBe(
      '2 of 5: Badr',
    );
  });

  it('fills a name used twice', () => {
    expect(fillTemplate('{a}{a}', { a: 'x' })).toBe('xx');
  });

  it('leaves a hole with no value, and text without holes, as it is', () => {
    expect(fillTemplate('Hello {who}', {})).toBe('Hello {who}');
    expect(fillTemplate('No holes', { who: 'x' })).toBe('No holes');
  });
});

describe('plural', () => {
  const problems = { one: '1 problem', other: '{count} problems' };

  it('uses the singular for one and the plural for every other count', () => {
    expect(plural(1, problems)).toBe('1 problem');
    expect(plural(0, problems)).toBe('0 problems');
    expect(plural(3, problems)).toBe('3 problems');
  });
});
