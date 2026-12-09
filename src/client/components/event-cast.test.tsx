import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { Composition, OrderComparison, ParticipantsPage } from '@/shared/model';

import { groupByRole } from './cast-groups';
import { compositionText } from './composition-text';
import { CAST_SHOWN, EventCast } from './event-cast';
import type { EventCastProps } from './event-cast';
import { OrderTabs } from './order-tabs';
import { titled } from './page-title';
import { PersonName } from './person-name';
import { readAsHref } from './read-as';
import type { EventPlace } from './read-as';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const [LIFE, EVENT, DUELS] = [0xa1, 0xe1, 0xe2].map(
  (n) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`,
) as [string, string, string];
const person = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const place: EventPlace = { release: 5, lifeId: LIFE };

describe('readAsHref', () => {
  it('reads an event as someone on the life’s page, and as the life with no query', () => {
    expect(readAsHref(place, EVENT, person(1))).toBe(
      `/r/5/lives/${LIFE}/read/${EVENT}?as=${person(1)}`,
    );
    expect(readAsHref(place, EVENT, LIFE)).toBe(`/r/5/lives/${LIFE}/read/${EVENT}`);
    expect(readAsHref(place, EVENT, 'everyone')).toBe(
      `/r/5/lives/${LIFE}/read/${EVENT}?as=everyone`,
    );
  });

  it('keeps the author’s telling on the life’s page', () => {
    expect(readAsHref({ ...place, order: 'telling' }, EVENT, person(1))).toBe(
      `/r/5/lives/${LIFE}/read/${EVENT}?order=telling&as=${person(1)}`,
    );
  });

  it('keeps a life’s reading page in reader v2 when the place is v2’s', () => {
    const v2: EventPlace = { ...place, order: 'time', v2: true };
    expect(readAsHref(v2, EVENT, person(1))).toBe(
      `/r/5/v2/lives/${LIFE}/read/${EVENT}?order=time&as=${person(1)}`,
    );
    expect(readAsHref(v2, EVENT, LIFE)).toBe(`/r/5/v2/lives/${LIFE}/read/${EVENT}?order=time`);
  });

  it('reads an event as someone on its own page, and as everyone with no query', () => {
    const own: EventPlace = { release: 5, lifeId: null };
    expect(readAsHref(own, EVENT, person(1))).toBe(`/r/5/events/${EVENT}?as=${person(1)}`);
    expect(readAsHref(own, EVENT, 'everyone')).toBe(`/r/5/events/${EVENT}`);
  });
});

describe('the cast of an event', () => {
  it('groups rows by role in the order the roles first appear', () => {
    const rows = [
      { role: 'b', n: 1 },
      { role: 'a', n: 2 },
      { role: 'b', n: 3 },
    ];
    expect(groupByRole(rows)).toEqual([
      { role: 'b', items: [rows[0], rows[2]] },
      { role: 'a', items: [rows[1]] },
    ]);
    expect(groupByRole([])).toEqual([]);
  });

  it('words who is in an event, as people and groups, never as a count of zero', () => {
    const text = (people: number, groups: number): string =>
      compositionText({ people, groups, roles: [] });
    expect(text(312, 1)).toBe('312 people and 1 group');
    expect(text(1, 2)).toBe('1 person and 2 groups');
    expect(text(5, 0)).toBe('5 people');
    expect(text(0, 3)).toBe('3 groups');
  });

  it('titles a page with what is read, then where', () => {
    expect(titled('Battle of Badr', 'The life of ʿAlī')).toEqual({
      title: '\u2068Battle of Badr\u2069 · \u2068The life of ʿAlī\u2069',
    });
  });
});

const entityOf = (n: number, name: string, type: 'person' | 'group' = 'person') => ({
  id: person(n),
  type,
  name,
  arabic: type === 'group' ? null : 'عمر',
  honorificKey: null,
  avatarKey: null,
});
const item = (n: number, role: string, roleLabel: string, headline: string | null) => ({
  entityId: person(n),
  eventId: EVENT,
  role,
  roleLabel,
  headline,
});

const composition: Composition = {
  people: 312,
  groups: 1,
  roles: [
    { role: 'commander', roleLabel: 'Commander', count: 1 },
    { role: 'combatant', roleLabel: 'Combatant', count: 296 },
  ],
};
const initial: ParticipantsPage = {
  items: [
    item(1, 'commander', 'Commander', 'Commanded the army'),
    ...[2, 3, 4, 5, 6, 7, 8].map((n) => item(n, 'combatant', 'Combatant', `Fought ${String(n)}`)),
    item(9, 'combatant', 'Opposing side', null),
  ],
  entities: [
    entityOf(1, 'The Prophet'),
    ...[2, 3, 4, 5, 6, 7, 8].map((n) => entityOf(n, `Companion ${String(n)}`)),
    entityOf(9, 'Quraysh', 'group'),
  ],
  total: 313,
  nextCursor: 'next.cursor',
};

const cast = (props: Partial<EventCastProps> = {}) =>
  renderToStaticMarkup(
    <EventCast
      place={place}
      event={{ id: EVENT, title: 'Battle of Badr' }}
      mode="reading"
      exclude={LIFE}
      weaveWith={LIFE}
      life={null}
      composition={composition}
      initial={initial}
      {...props}
    />,
  );

describe('the cast under an article', () => {
  it('heads the list with the event and who is in it, in the author’s order', () => {
    const html = cast();
    expect(html).toContain('Others at Battle of Badr');
    expect(html).toContain('312 people and 1 group · in the author’s order');
  });

  it('names everyone when no one’s part leads', () => {
    expect(cast({ exclude: null })).toContain('Everyone at Battle of Badr');
  });

  it('shows the first few, with the role and headline of each, and says how many are loaded', () => {
    const html = cast();
    expect(html.match(/class="_person_/g)).toHaveLength(CAST_SHOWN);
    expect(html).toContain('The Prophet');
    expect(html).toContain('Commanded the army');
    expect(html).toContain('Showing 6 of 313 · only headlines load here, so long lists stay fast');
    expect(html).not.toContain('Companion 8');
  });

  it('offers the next page, by name, and never loads the whole list', () => {
    expect(cast()).toContain('Show 20 more');
    expect(
      cast({
        initial: { ...initial, items: initial.items.slice(0, 2), nextCursor: null, total: 2 },
      }),
    ).not.toContain(' more');
  });

  it('has a chip for every role, with its count, and one for all of them', () => {
    const html = cast();
    expect(html).toContain('aria-label="Filter by role"');
    expect(html).toContain('>All 313<');
    expect(html).toContain('>Commander 1<');
    expect(html).toContain('>Combatant 296<');
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  });

  it('has no chips when everyone played one part', () => {
    const one: Composition = { ...composition, roles: composition.roles.slice(0, 1) };
    expect(cast({ composition: one })).not.toContain('Filter by role');
  });

  it('reads each person as them, and weaves them in with the life', () => {
    const html = cast();
    expect(html).toContain(`href="/r/5/lives/${LIFE}/read/${EVENT}?as=${person(1)}"`);
    expect(html).toContain('aria-label="Read as The Prophet"');
    expect(html).toContain(
      `href="/r/5/weave?entities=${LIFE},${person(1)}&amp;mode=lanes&amp;cursor=event:${EVENT}"`,
    );
    expect(html).toContain('aria-label="Weave in The Prophet"');
  });

  it('is one row for each person, with the short "Read as" link and "+ Weave in" together', () => {
    const html = cast();
    const rows = html.split('<li class="_person_').slice(1);
    expect(rows).toHaveLength(CAST_SHOWN);
    for (const row of rows) {
      expect(row).toMatch(/aria-label="Read as [^"]+"[^>]*>Read as<\/a>/);
      expect(row).toMatch(/aria-label="Weave in [^"]+"[^>]*>\+ Weave in<\/a>/);
      expect(row.indexOf('Read as</a>')).toBeLessThan(row.indexOf('+ Weave in'));
    }
    // No pronoun data, so the link never says him or her.
    expect(html).not.toMatch(/Read as (him|her)/);
  });

  it('offers "Compare with…" for the life in view, from this event, and not without a life', () => {
    expect(cast()).toContain(`href="/r/5/compare?entities=${LIFE}&amp;event=${EVENT}"`);
    expect(cast()).toContain('Compare with…');
    expect(cast({ weaveWith: null })).not.toContain('Compare with…');
  });

  it('links to the page of everyone, for narrow screens, with the life in view', () => {
    expect(cast()).toContain(`href="/r/5/events/${EVENT}/people?life=${LIFE}"`);
    expect(cast({ place: { release: 5, lifeId: null } })).toContain(
      `href="/r/5/events/${EVENT}/people"`,
    );
    expect(cast()).toContain('Others at Battle of Badr · 312 people and 1 group');
  });

  it('shows a group with the shape of one, and a person’s name in both scripts', () => {
    const html = cast({ initial: { ...initial, items: initial.items.slice(8) } });
    expect(html).toContain('Quraysh');
    expect(html).toMatch(/glyphGroup/);
  });

  it('says so when no one is left to list', () => {
    expect(cast({ initial: { items: [], entities: [], total: 0, nextCursor: null } })).toContain(
      'No one matches.',
    );
  });
});

describe('everyone in an event', () => {
  const life = entityOf(1, 'The Prophet');
  const people = (props: Partial<EventCastProps> = {}) =>
    cast({
      mode: 'people',
      exclude: null,
      life,
      weaveWith: life.id,
      place: { ...place, lifeId: life.id },
      ...props,
    });

  it('has a search box, the chips, and the rows grouped by part with a count', () => {
    const html = people();
    expect(html).toContain('type="search"');
    expect(html).toContain('placeholder="Find a person or role"');
    expect(html).toContain('aria-label="Filter by part played"');
    expect(html.indexOf('>Commander<')).toBeLessThan(html.indexOf('>Combatant<'));
    expect(html).not.toContain('Others at');
  });

  it('shows a page of rows rather than the first few', () => {
    expect(people().match(/class="_person_/g)).toHaveLength(9);
  });

  it('locks the life in view into the selection, and says so', () => {
    const html = people();
    expect(html).toContain('data-locked=""');
    expect(html).toMatch(
      /<input[^>]*checked=""[^>]*disabled=""|<input[^>]*disabled=""[^>]*checked=""/,
    );
    expect(html).toContain('0 selected · The Prophet is already in your view');
  });

  it('offers no weave until someone is picked, and reads each as them on the life’s page', () => {
    const html = people();
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('Weave lives in');
    expect(html).toContain(`href="/r/5/lives/${life.id}/read/${EVENT}?as=${person(2)}"`);
    expect(html).not.toContain('+ Weave in');
  });

  it('puts every row on a checkbox that weaves that life in', () => {
    expect(people()).toContain('aria-label="Weave in Companion 2"');
  });
});

describe('before or after', () => {
  const comparisons: OrderComparison[] = [
    {
      id: LIFE,
      title: 'ʿAlī marries Fāṭimah',
      answer: 'before',
      words: { head: 'After Battle of Badr.', detail: 'It comes later.' },
    },
    {
      id: DUELS,
      title: 'The change of the qibla',
      answer: 'unknown',
      words: { head: 'The change of the qibla: order not known.', detail: 'We don’t guess.' },
    },
  ];

  it('has a tab for each neighbour, and the answer for the first in plain words', () => {
    const html = renderToStaticMarkup(
      <OrderTabs eventTitle="Battle of Badr" comparisons={comparisons} />,
    );
    expect(html).toContain('Before or after?');
    expect(html).toContain('Compare Battle of Badr with');
    expect(html).toContain('>ʿAlī marries Fāṭimah<');
    expect(html).toContain('>The change of the qibla<');
    expect(html).toContain('<b>After Battle of Badr.</b>');
    expect(html).not.toContain('data-unknown');
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  });

  it('says nothing when there is nothing to compare', () => {
    expect(renderToStaticMarkup(<OrderTabs eventTitle="Badr" comparisons={[]} />)).toBe('');
  });
});

describe('a person’s name', () => {
  it('is in both scripts, with the honorific the entity has', () => {
    const html = renderToStaticMarkup(
      <PersonName
        entity={{
          id: person(1),
          type: 'person',
          name: 'The Prophet',
          arabic: 'محمد',
          honorificKey: 'prophet',
          avatarKey: null,
        }}
      />,
    );
    expect(html).toContain('class="name-latin">The Prophet');
    expect(html).toMatch(/<bdi lang="ar" dir="rtl"[^>]*>محمد<\/bdi>/);
    expect(html).toContain('class="honorific"');
  });

  it('is the transliteration alone for a name with no Arabic form and no honorific', () => {
    const html = renderToStaticMarkup(
      <PersonName
        entity={{
          id: person(2),
          type: 'group',
          name: 'Quraysh',
          arabic: null,
          honorificKey: null,
          avatarKey: null,
        }}
      />,
    );
    expect(html).toBe('<span class="name-latin" data-solo="">Quraysh</span>');
  });
});
