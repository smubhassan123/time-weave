import { describe, expect, it } from 'vitest';

import { hrefs } from './hrefs';
import { comparisonQuerySchema } from './public-api';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

describe('hrefs', () => {
  it('pins every page to the release number', () => {
    expect(hrefs.entity(3, A)).toBe(`/r/3/lives/${A}`);
    expect(hrefs.event(3, A)).toBe(`/r/3/events/${A}`);
    expect(hrefs.source(3, A)).toBe(`/r/3/sources/${A}`);
    expect(hrefs.asset(3, A)).toBe(`/r/3/assets/${A}`);
  });

  it('opens the undated events of a life under the life’s own page', () => {
    expect(hrefs.undated(3, A)).toBe(`${hrefs.entity(3, A)}/undated`);
  });

  it('opens a life at its start, or at an event', () => {
    expect(hrefs.lifeReading(7, A)).toBe(`/r/7/lives/${A}/read`);
    expect(hrefs.lifeReading(7, A, B)).toBe(`/r/7/lives/${A}/read/${B}`);
  });

  it('opens a life in the author’s telling only when asked, and keeps it in the query', () => {
    expect(hrefs.lifeReading(7, A, B, 'time')).toBe(`/r/7/lives/${A}/read/${B}`);
    expect(hrefs.lifeReading(7, A, B, 'telling')).toBe(`/r/7/lives/${A}/read/${B}?order=telling`);
    expect(hrefs.lifeReading(7, A, undefined, 'telling')).toBe(
      `/r/7/lives/${A}/read?order=telling`,
    );
  });

  it('opens an event read as someone, on the life’s page or on its own', () => {
    expect(hrefs.event(7, A, B)).toBe(`/r/7/events/${A}?as=${B}`);
    expect(hrefs.event(7, A, 'everyone')).toBe(`/r/7/events/${A}?as=everyone`);
    expect(hrefs.lifeReading(7, A, B, 'time', B)).toBe(`/r/7/lives/${A}/read/${B}?as=${B}`);
    expect(hrefs.lifeReading(7, A, B, 'telling', 'everyone')).toBe(
      `/r/7/lives/${A}/read/${B}?order=telling&as=everyone`,
    );
  });

  it('lists everyone in an event, with the life in view when there is one', () => {
    expect(hrefs.eventPeople(7, A)).toBe(`/r/7/events/${A}/people`);
    expect(hrefs.eventPeople(7, A, B)).toBe(`/r/7/events/${A}/people?life=${B}`);
  });

  it('opens a path at its start, or at a step', () => {
    expect(hrefs.path(7, A)).toBe(`/r/7/paths/${A}`);
    expect(hrefs.path(7, A, B)).toBe(`/r/7/paths/${A}/read/${B}`);
  });

  it('builds a weave link that the comparison query accepts', () => {
    const href = hrefs.comparison(7, { entities: [B, A], mode: 'merged' });
    expect(href).toBe(`/r/7/weave?entities=${B},${A}&mode=merged`);
    const query = Object.fromEntries(new URL(href, 'https://example.test').searchParams);
    expect(comparisonQuerySchema.parse(query)).toMatchObject({ entities: [B, A], mode: 'merged' });
  });
});
