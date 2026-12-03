import { describe, expect, it } from 'vitest';

import { newEventRoute, newEventWithRoute } from './author-routes';

describe('the new event route', () => {
  it('carries the entity the event starts with, and nothing else', () => {
    const id = '00000000-0000-4000-8000-0000000000e1';
    expect(newEventWithRoute(id)).toBe(`${newEventRoute}?with=${id}`);
  });

  it('keeps an id that is not one safe in the address', () => {
    expect(newEventWithRoute('a&b=c')).toBe(`${newEventRoute}?with=a%26b%3Dc`);
  });
});
