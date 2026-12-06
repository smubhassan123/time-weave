import { describe, expect, it } from 'vitest';

import {
  entityRoute,
  eventRoute,
  newEventRoute,
  featuredRoute,
  newEventWithRoute,
  passageRoute,
  pathRoute,
  sourceRoute,
  targetRoute,
} from './author-routes';

describe('the new event route', () => {
  it('carries the entity the event starts with, and nothing else', () => {
    const id = '00000000-0000-4000-8000-0000000000e1';
    expect(newEventWithRoute(id)).toBe(`${newEventRoute}?with=${id}`);
  });

  it('keeps an id that is not one safe in the address', () => {
    expect(newEventWithRoute('a&b=c')).toBe(`${newEventRoute}?with=a%26b%3Dc`);
  });
});

describe('where a workspace target leads', () => {
  it('goes to the editor of the item', () => {
    expect(targetRoute({ type: 'entity', id: 'a' })).toBe(entityRoute('a'));
    expect(targetRoute({ type: 'event', id: 'b' })).toBe(eventRoute('b'));
    expect(targetRoute({ type: 'reading_path', id: 'c' })).toBe(pathRoute('c'));
    expect(targetRoute({ type: 'featured_comparison', id: 'e' })).toBe(featuredRoute('e'));
    expect(targetRoute({ type: 'source', id: 'd' })).toBe(sourceRoute('d'));
    expect(targetRoute({ type: 'passage', id: 'f' })).toBe(passageRoute('f'));
  });
});
