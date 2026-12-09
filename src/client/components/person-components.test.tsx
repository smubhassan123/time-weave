import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { honorifics } from '@/shared/conventions';
import { strings } from '@/shared/strings';

import { PersonAbout } from './person-about';
import { PersonGlance } from './person-glance';
import { PersonHero } from './person-hero';
import {
  PersonAlsoKnownAs,
  PersonChapters,
  PersonPaths,
  PersonSharedMost,
  PersonUndated,
} from './person-sections';
import { UndatedOrder } from './undated-order';

const LIFE = '00000000-0000-4000-8000-0000000000a1';
const OTHER = '00000000-0000-4000-8000-0000000000b1';
const [A, B, C, D, E] = [1, 2, 3, 4, 5].map(
  (n) => `0000000${String(n)}-0000-4000-8000-000000000000`,
) as [string, string, string, string, string];
const count = (html: string, name: string) =>
  [...html.matchAll(new RegExp(`class="[^"]*\\b_${name}_[0-9a-f]+`, 'g'))].length;

describe('the About of a person page', () => {
  const html = (about: string) => renderToStaticMarkup(<PersonAbout html={about} />);

  it('shows all of it before the page runs, so no text is hidden from a reader without script', () => {
    const shown = html('<p dir="auto">Tall and lean.</p><p dir="auto">Known for patience.</p>');
    expect(shown).toContain(strings.person.about.heading);
    expect(shown).toContain('Tall and lean.');
    expect(shown).toContain('Known for patience.');
    // Folding needs a measure of the lines, which only the browser has.
    expect(shown).not.toContain(strings.person.about.readInFull);
    expect(shown).not.toContain('max-height');
  });
});

describe('the head of a person page', () => {
  const hero = renderToStaticMarkup(
    <PersonHero
      release={4}
      id={LIFE}
      type="person"
      name="Abu Bakr"
      arabic="أبو بكر"
      honorific={honorifics.companion.forms}
      honorificKey="companion"
      avatarKey={null}
      summary="A cloth merchant of Mecca."
      aboutHtml={null}
      parts={[
        { part: 'kunya', value: 'Abū Bakr' },
        { part: 'nisba', value: 'التيمي' },
      ]}
      events={31}
    />,
  );

  it('names the person in both scripts with the honorific, and the kind of page', () => {
    expect(hero).toContain('<h1');
    expect(hero).toContain('class="name-latin">Abu Bakr</span>');
    expect(hero).toContain(strings.person.kinds.person);
    expect(hero).toContain(honorifics.companion.forms.english);
    expect(hero).toContain('A cloth merchant of Mecca.');
  });

  it('draws the avatar of the life’s kind', () => {
    expect(hero).toContain('M26 11 L30 22 L41 26 L30 30 L26 41 L22 30 L11 26 L22 22 Z');
  });

  it('isolates every Arabic string, in the name and the name parts', () => {
    const isolated = [...hero.matchAll(/<bdi lang="ar" dir="rtl"[^>]*>([^<]*)<\/bdi>/g)].map(
      (match) => match[1],
    );
    expect(isolated).toEqual(expect.arrayContaining(['أبو بكر', 'التيمي']));
    expect(hero).toContain('Abū Bakr');
  });

  it('labels each name part the person has, and no part it has not', () => {
    expect(hero).toContain(strings.person.names.parts.kunya);
    expect(hero).toContain(strings.person.names.parts.nisba);
    expect(hero).not.toContain(strings.person.names.parts.ism);
  });

  it('has two visible links: read the life, and weave it beside someone', () => {
    expect(hero).toContain(`href="/r/4/lives/${LIFE}/read"`);
    expect(hero).toContain('Read this life · 31 events');
    expect(hero).toContain(`href="/r/4/weave?entities=${LIFE}&amp;mode=lanes"`);
    expect(hero).toContain(strings.person.weave.beside);
    expect(hero).toContain(strings.person.weave.short);
  });

  it('puts the two links above the About, so a long About never pushes them down', () => {
    const withAbout = renderToStaticMarkup(
      <PersonHero
        release={4}
        id={LIFE}
        type="person"
        name="Abu Bakr"
        arabic="أبو بكر"
        honorific={undefined}
        honorificKey={null}
        avatarKey={null}
        summary="A cloth merchant of Mecca."
        aboutHtml={'<p dir="auto">Tall and lean.</p>'}
        parts={[]}
        events={31}
      />,
    );
    const at = (text: string) => withAbout.indexOf(text);
    expect(at('A cloth merchant of Mecca.')).toBeLessThan(at('Read this life'));
    expect(at('Weave beside someone')).toBeLessThan(at(strings.person.about.heading));
    expect(at(strings.person.about.heading)).toBeLessThan(at('Tall and lean.'));
  });

  it('puts the Arabic name under the title', () => {
    expect(hero.indexOf('</h1>')).toBeLessThan(hero.lastIndexOf('أبو بكر'));
    expect(hero).toMatch(/<span class="_arabic_[0-9a-f]+"><bdi lang="ar"[^>]*>أبو بكر<\/bdi>/);
  });

  it('has nothing to read for a life with no events, and shows no names section for no parts', () => {
    const bare = renderToStaticMarkup(
      <PersonHero
        release={4}
        id={LIFE}
        type="polity"
        name="The Umayyads"
        arabic={undefined}
        honorific={undefined}
        honorificKey={null}
        avatarKey={null}
        summary={null}
        aboutHtml={null}
        parts={[]}
        events={0}
      />,
    );
    expect(bare).not.toContain('/read"');
    expect(bare).not.toContain(strings.person.names.label);
    expect(bare).toContain(strings.person.kinds.polity);
    expect(bare).toContain('data-solo=""');
  });
});

describe('life at a glance', () => {
  const when = (ce: string) => ({ ah: ce, ce });

  it('marks a date that is a range with a dashed marker and words, and a day with neither', () => {
    const html = renderToStaticMarkup(
      <PersonGlance
        type="person"
        rows={[
          {
            kind: 'born',
            years: null,
            when: when('Sometime between 572 CE and 574 CE'),
            range: true,
            wordings: [],
            sources: [],
          },
          { kind: 'chapter', id: A, title: 'The Meccan years', when: when('610–622 CE') },
          { kind: 'office', id: B, title: 'Caliph', when: when('11–13 AH') },
          {
            kind: 'died',
            years: null,
            when: when('1 January 634 CE'),
            range: false,
            wordings: [],
            sources: [],
          },
        ]}
        lived={null}
      />,
    );
    expect(count(html, 'range')).toBe(1);
    expect(html).toContain(strings.person.glance.rangeLabel);
    expect(html).toContain(strings.person.glance.rangeNote);
    expect(html).toContain('Sometime between 572 CE and 574 CE');
    expect(html).toContain('The Meccan years');
    expect(html).toContain('<b class="_kind_');
    // Born, the two chapters and died, in that order.
    const order = ['Born', 'The Meccan years', 'Caliph', 'Died'].map((word) => html.indexOf(word));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order).not.toContain(-1);
  });

  it('puts the years beside the marks, in the order of the rows, and none where there are none', () => {
    const html = renderToStaticMarkup(
      <PersonGlance
        type="person"
        rows={[
          {
            kind: 'born',
            years: when('572–574 CE'),
            when: when('Sometime between 572 CE and 574 CE'),
            range: true,
            wordings: [],
            sources: [],
          },
          { kind: 'chapter', id: A, title: 'The Meccan years', when: when('610–622 CE') },
          { kind: 'died', years: null, when: null, range: false, wordings: [], sources: [] },
        ]}
        lived={null}
      />,
    );
    const years = [
      ...html.matchAll(
        /<span class="_year_[0-9a-f]+"([^>]*)>(.*?)<\/span>(?=<span class="_marker_)/g,
      ),
    ];
    expect(years).toHaveLength(3);
    expect(years[0]?.[2]).toContain('572–574 CE');
    // The born row says the date in words already, so a screen reader skips the scale there.
    expect(years[0]?.[1]).toContain('aria-hidden="true"');
    // A chapter has its years only here, so they are read.
    expect(years[1]?.[2]).toContain('610–622 CE');
    expect(years[1]?.[1]).toBe('');
    // A chapter's words are its title; its years are not said twice.
    expect(html.match(/610–622 CE/g)).toHaveLength(2);
    expect(years[2]?.[2]).toBe('');
  });

  it('says the date is unknown where the release has none, and never a made-up one', () => {
    const html = renderToStaticMarkup(
      <PersonGlance
        type="person"
        rows={[
          { kind: 'born', years: null, when: null, range: false, wordings: [], sources: [] },
          { kind: 'died', years: null, when: null, range: false, wordings: [], sources: [] },
        ]}
        lived={null}
      />,
    );
    expect(html.match(new RegExp(strings.person.glance.unknown, 'g'))).toHaveLength(2);
    expect(count(html, 'range')).toBe(0);
    expect(html).not.toContain(strings.person.glance.rangeNote);
  });

  it('ends a life that goes on with "continues", which is not an unknown end', () => {
    const html = renderToStaticMarkup(
      <PersonGlance
        type="person"
        rows={[
          {
            kind: 'born',
            years: null,
            when: when('570 CE'),
            range: false,
            wordings: [],
            sources: [],
          },
          { kind: 'continues' },
        ]}
        lived={null}
      />,
    );
    expect(html).toContain(strings.person.glance.continues);
    expect(html).not.toContain('Died');
    expect(html).not.toContain(strings.person.glance.unknown);
  });

  it('has the length of the life in both kinds of year for the display setting to choose', () => {
    const html = renderToStaticMarkup(
      <PersonGlance
        type="person"
        rows={[]}
        lived={{
          lunar: 'Lived about 61 to 63 lunar years',
          solar: 'Lived about 59 to 61 solar years',
        }}
      />,
    );
    expect(html).toContain('<span class="age-lunar">Lived about 61 to 63 lunar years</span>');
    expect(html).toContain('<span class="age-solar">Lived about 59 to 61 solar years</span>');
  });
});

describe('life at a glance for each kind of entity', () => {
  const when = (ce: string) => ({ ah: ce, ce });

  it('words a polity as founded and ended', () => {
    const html = renderToStaticMarkup(
      <PersonGlance
        type="polity"
        rows={[
          {
            kind: 'born',
            years: null,
            when: when('661 CE'),
            range: false,
            wordings: [],
            sources: [],
          },
          {
            kind: 'died',
            years: null,
            when: when('750 CE'),
            range: false,
            wordings: [],
            sources: [],
          },
        ]}
        lived={null}
      />,
    );
    expect(html).toContain('Founded');
    expect(html).toContain('Ended');
    expect(html).not.toMatch(/Born|Died/);
  });

  it('words an ongoing group as emerged and continues, and a person as born and died', () => {
    const group = renderToStaticMarkup(
      <PersonGlance
        type="group"
        rows={[
          {
            kind: 'born',
            years: null,
            when: when('610 CE'),
            range: false,
            wordings: [],
            sources: [],
          },
          { kind: 'continues' },
        ]}
        lived={null}
      />,
    );
    expect(group).toContain('Emerged');
    expect(group).toContain(strings.person.glance.continues);
    expect(group).toContain(strings.person.glance.continuesNote);
    expect(group).not.toMatch(/Born|Died|Ended/);
    expect(strings.person.glance.continuesNote).not.toMatch(/\blife\b/i);
    const person = renderToStaticMarkup(
      <PersonGlance
        type="person"
        rows={[
          {
            kind: 'born',
            years: null,
            when: when('570 CE'),
            range: false,
            wordings: [],
            sources: [],
          },
          {
            kind: 'died',
            years: null,
            when: when('632 CE'),
            range: false,
            wordings: [],
            sources: [],
          },
        ]}
        lived={null}
      />,
    );
    expect(person).toMatch(/Born[\s\S]*Died/);
  });
});

describe('the sections of a person page', () => {
  it('links a chapter with events to where its reading begins, and one with none to nothing', () => {
    const html = renderToStaticMarkup(
      <PersonChapters
        release={4}
        lifeId={LIFE}
        chapters={[
          {
            id: A,
            title: 'The Meccan years',
            office: false,
            when: { ah: '1', ce: '610 CE' },
            events: 9,
            firstEventId: B,
          },
          { id: C, title: 'Caliph', office: true, when: null, events: 0, firstEventId: null },
        ]}
      />,
    );
    expect(html).toContain(`href="/r/4/lives/${LIFE}/read/${B}"`);
    expect(html).toContain('9 events');
    expect(strings.person.chapters.noEvents).toBe('No events placed in it');
    expect(html).toContain(strings.person.chapters.noEvents);
    expect(html).toContain(strings.person.chapters.office);
    expect(html.match(/<a /g)).toHaveLength(1);
  });

  it('leaves out an empty list of chapters, others, paths and names', () => {
    expect(renderToStaticMarkup(<PersonChapters release={4} lifeId={LIFE} chapters={[]} />)).toBe(
      '',
    );
    expect(renderToStaticMarkup(<PersonSharedMost release={4} lifeId={LIFE} others={[]} />)).toBe(
      '',
    );
    expect(renderToStaticMarkup(<PersonPaths release={4} paths={[]} />)).toBe('');
    expect(renderToStaticMarkup(<PersonAlsoKnownAs names={[]} />)).toBe('');
    expect(
      renderToStaticMarkup(<PersonUndated release={4} lifeId={LIFE} total={0} named={[]} />),
    ).toBe('');
  });

  it('links each life that shared the most to the weave of the two', () => {
    const html = renderToStaticMarkup(
      <PersonSharedMost
        release={4}
        lifeId={LIFE}
        others={[
          {
            id: OTHER,
            name: 'ʿUmar',
            arabic: 'عمر',
            honorific: undefined,
            entityType: 'person',
            honorificKey: null,
            avatarKey: null,
            shared: 1,
          },
        ]}
      />,
    );
    expect(html).toContain(`href="/r/4/weave?entities=${LIFE},${OTHER}&amp;mode=lanes"`);
    expect(html).toContain('1 shared event');
    expect(html).toContain('aria-label="Weave ʿUmar beside this life"');
    expect(html).toContain('<bdi lang="ar" dir="rtl"');
  });

  it('says how many events have no date, names the first few, and links to the order', () => {
    const html = renderToStaticMarkup(
      <PersonUndated
        release={4}
        lifeId={LIFE}
        total={5}
        named={[
          { id: A, title: 'Frees Bilāl' },
          { id: B, title: 'Builds a place of prayer' },
        ]}
      />,
    );
    expect(html).toContain(`href="/r/4/lives/${LIFE}/undated"`);
    expect(html).toContain('5 events without a date');
    expect(html).toContain('Frees Bilāl, Builds a place of prayer and 3 more');
    expect(html).toContain(strings.person.undated.body);
    expect(html).toContain(strings.person.undated.link);
    // Said as order, never as dates.
    expect(html).not.toMatch(/\bCE\b|\bAH\b/);
  });

  it('isolates an Arabic alias and links a path with its step count', () => {
    const names = renderToStaticMarkup(<PersonAlsoKnownAs names={['al-Ṣiddīq', 'الصديق']} />);
    expect(names).toContain('al-Ṣiddīq');
    expect(names).toContain('<bdi lang="ar" dir="rtl"');
    const paths = renderToStaticMarkup(
      <PersonPaths release={4} paths={[{ id: A, title: 'From Mecca to Medina', steps: 11 }]} />,
    );
    expect(paths).toContain(`href="/r/4/paths/${A}"`);
    expect(paths).toContain('11 events');
  });
});

describe('undated events as a branching order', () => {
  const node = (id: string, title: string, after: string[] = [], readable = true) => ({
    id,
    title,
    after,
    readable,
  });
  /** `A before B` and `A before C`: two branches. */
  const branching = [
    [
      [node(A, 'Accepts Islam')],
      [node(B, 'Frees Bilāl', ['Accepts Islam']), node(C, 'Frees ʿĀmir', ['Accepts Islam'])],
    ],
  ];
  const html = renderToStaticMarkup(
    <UndatedOrder release={4} lifeId={LIFE} branches={branching} alone={[]} />,
  );

  it('draws A before B and A before C as two branches on one rank, each after A', () => {
    expect(count(html, 'rank')).toBe(2);
    expect(count(html, 'node')).toBe(3);
    expect(html.match(/After Accepts Islam/g)).toHaveLength(2);
    expect(html).toContain(`href="/r/4/lives/${LIFE}/read/${B}"`);
    expect(html).toContain(`href="/r/4/lives/${LIFE}/read/${C}"`);
  });

  it('never reads equal rank as simultaneous: it says the order is not known', () => {
    expect(html).toContain(strings.undated.orderUnknown);
    expect(html.match(new RegExp(strings.undated.orderUnknown, 'g'))).toHaveLength(1);
    expect(html).not.toMatch(/same time|simultaneous|at once|together/i);
  });

  it('shows a date as unknown for every event, and no date', () => {
    expect(html.match(new RegExp(strings.undated.dateUnknown, 'g'))).toHaveLength(3);
    expect(html).not.toMatch(/\b(CE|AH|BH|BCE)\b/);
  });

  it('says nothing about the order of a rank of one, or of a chain', () => {
    const chain = renderToStaticMarkup(
      <UndatedOrder
        release={4}
        lifeId={LIFE}
        branches={[[[node(A, 'First')], [node(B, 'Second', ['First'])]]]}
        alone={[]}
      />,
    );
    expect(chain).not.toContain(strings.undated.orderUnknown);
  });

  it('draws separate groups apart and says how they line up is not known', () => {
    const two = renderToStaticMarkup(
      <UndatedOrder
        release={4}
        lifeId={LIFE}
        branches={[
          [[node(A, 'First')], [node(B, 'Second', ['First'])]],
          [[node(D, 'Third')], [node(E, 'Fourth', ['Third'])]],
        ]}
        alone={[]}
      />,
    );
    expect(count(two, 'ranks')).toBe(2);
    expect(two).toContain(strings.undated.separate);
    expect(html).not.toContain(strings.undated.separate);
  });

  it('counts a phase or an office but does not link its card, which is not an event to read', () => {
    const plain = renderToStaticMarkup(
      <UndatedOrder
        release={4}
        lifeId={LIFE}
        branches={[]}
        alone={[{ id: A, title: 'Ali in Medina', readable: false }]}
      />,
    );
    expect(plain).toContain('Ali in Medina');
    expect(plain).not.toContain('<a ');
  });

  it('lists events tied to nothing under "not yet tied to anything dated"', () => {
    const alone = renderToStaticMarkup(
      <UndatedOrder
        release={4}
        lifeId={LIFE}
        branches={[]}
        alone={[{ id: A, title: 'Builds a place of prayer', readable: true }]}
      />,
    );
    expect(alone).toContain(strings.undated.alone.heading);
    expect(alone).toContain(strings.undated.alone.note.replace("'", '&#x27;'));
    expect(alone).toContain('Builds a place of prayer');
    expect(count(alone, 'ranks')).toBe(0);
  });
});
