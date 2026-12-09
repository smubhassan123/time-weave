import { readFileSync } from 'node:fs';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { Composition, ParticipantsPage } from '@/shared/model';

import { CAST_SHOWN } from './event-cast';
import { ReaderV2People } from './reader-v2-people';
import type { ReaderV2PeopleProps } from './reader-v2-people';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
// The avatar's drawing is LifeGlyph's own; here only which kind of life it is asked for.
vi.mock('./life-glyph', () => ({
  LifeGlyph: ({ entityType, avatarKey }: { entityType: string; avatarKey: string | null }) => (
    <i data-glyph={entityType} data-avatar={avatarKey ?? undefined} />
  ),
}));

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const EVENT = id(900);
const LIFE = id(901);

const entityOf = (
  n: number,
  name: string,
  type: 'person' | 'polity' | 'group' = 'person',
  honorificKey: string | null = null,
  avatarKey: string | null = null,
) => ({ id: id(n), type, name, arabic: null, honorificKey, avatarKey });
const item = (n: number, role: string, roleLabel: string) => ({
  entityId: id(n),
  eventId: EVENT,
  role,
  roleLabel,
  headline: null,
});

const composition = (count: number): Composition => ({
  people: count - 2,
  groups: 2,
  roles: [
    { role: 'commander', roleLabel: 'Commander', count: 1 },
    { role: 'combatant', roleLabel: 'Combatant', count: count - 1 },
  ],
});

/** A first page of `count` others: a commander, a polity, a group, then combatants. */
const page = (count: number): ParticipantsPage => ({
  items: [
    item(1, 'commander', 'Commander'),
    item(2, 'combatant', 'Opposing side'),
    item(3, 'combatant', 'Opposing side'),
    ...Array.from({ length: Math.min(count, 20) - 3 }, (_, index) =>
      item(10 + index, 'combatant', 'Combatant'),
    ),
  ],
  entities: [
    entityOf(1, 'Abu Bakr', 'person', 'prophet-peace', 'companion-ruby'),
    entityOf(2, 'Quraysh', 'group'),
    entityOf(3, 'The Caliphate', 'polity'),
    ...Array.from({ length: Math.min(count, 20) - 3 }, (_, index) =>
      entityOf(10 + index, `Companion ${String(index)}`),
    ),
  ],
  total: count,
  nextCursor: count > 20 ? 'next' : null,
});

const people = (count: number, props: Partial<ReaderV2PeopleProps> = {}) =>
  renderToStaticMarkup(
    <ReaderV2People
      place={{ release: 5, lifeId: LIFE, v2: true }}
      event={{ id: EVENT, title: 'Battle of Badr' }}
      exclude={LIFE}
      composition={composition(count)}
      participants={page(count)}
      {...props}
    />,
  );

/** The side column's list: what comes before the sheet. */
const sideOf = (html: string) => html.slice(0, html.indexOf('<dialog'));

describe('People in this event, in the side column', () => {
  it('shows the first rows only, each with their part on the right, and links their page', () => {
    const side = sideOf(people(314));
    expect(side).toContain('People in this event');
    expect(side.match(/<li/g)).toHaveLength(CAST_SHOWN);
    expect(side).toContain('Abu Bakr');
    expect(side).toContain('Opposing side');
    expect(side).toContain(`href="/r/5/lives/${id(1)}"`);
    expect(side).not.toContain('Companion 3');
    expect(side.indexOf('Abu Bakr')).toBeLessThan(side.indexOf('Commander'));
  });

  it('says how many people there are in all, and only when there are more than the rows', () => {
    expect(sideOf(people(314))).toContain('All 314 people');
    // Without script it opens the page of everyone in the event.
    expect(sideOf(people(314))).toContain(`href="/r/5/events/${EVENT}/people?life=${LIFE}"`);
    const few = people(CAST_SHOWN);
    expect(few).not.toContain('All ');
    expect(few).not.toContain('<dialog');
    expect(people(CAST_SHOWN + 1)).toContain(`All ${String(CAST_SHOWN + 1)} people`);
  });

  it('has nothing to show when no one else took part', () => {
    expect(
      people(0, { participants: { items: [], entities: [], total: 0, nextCursor: null } }),
    ).toBe('');
  });

  it('draws each row’s avatar with LifeGlyph, the kind of their life, at 18px', () => {
    const side = sideOf(people(314));
    // A polity and a group have an avatar of their own kind, not a person's.
    expect([...side.matchAll(/data-glyph="(\w+)"/g)].map((found) => found[1])).toEqual([
      'person',
      'group',
      'polity',
      'person',
      'person',
      'person',
    ]);
    // The avatar the author chose is passed on.
    expect(side).toContain('data-avatar="companion-ruby"');
    const styles = readFileSync(new URL('./event-cast.module.css', import.meta.url), 'utf8');
    expect(styles).toMatch(/\.avatar\s*\{[^}]*--glyph-size: 18px/);
  });
});

describe('everyone in the sheet', () => {
  it('opens in the shared sheet, titled as the section is', () => {
    const html = people(314);
    expect(html).toContain('<dialog');
    expect(html).toMatch(/<h2[^>]*>People in this event<\/h2>/);
  });

  it('groups them by part, as the people page does, with the count of each', () => {
    const sheet = people(314).slice(people(314).indexOf('<dialog'));
    expect(sheet.indexOf('Commander')).toBeLessThan(sheet.indexOf('Combatant'));
    expect(sheet).toMatch(/Commander<\/span><span[^>]*>1<\/span>/);
    expect(sheet).toMatch(/Combatant<\/span><span[^>]*>313<\/span>/);
    // Every row of the first page, with the avatar of its kind of life and a link to its page.
    expect(sheet).toContain('Companion 16');
    expect(sheet.match(/data-glyph=/g)).toHaveLength(20);
    expect(sheet).toContain(`href="/r/5/lives/${id(10)}"`);
  });

  it('loads more of the list inside the sheet, 20 at a time', () => {
    const sheet = people(314).slice(people(314).indexOf('<dialog'));
    expect(sheet).toContain('Show 20 more');
    expect(sheet).toContain('Showing 20 of 314');
  });

  it('has nothing to pick, weave or search, which belong to the people page', () => {
    const sheet = people(314).slice(people(314).indexOf('<dialog'));
    for (const absent of ['type="checkbox"', 'type="search"', 'Weave', 'Read as']) {
      expect(sheet).not.toContain(absent);
    }
  });
});
