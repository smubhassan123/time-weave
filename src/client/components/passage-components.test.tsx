import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { QURAN_SURAHS } from '@/shared/model';
import type { PassageEventView, PassageView } from '@/shared/model';

import { PassageList } from './passage-card';
import { PassageWhen } from './passage-when';
import { SurahList } from './surah-list';

const [A, B, C, ERA] = [1, 2, 3, 4].map(
  (n) => `00000000-0000-4000-8000-00000000000${String(n)}`,
) as [string, string, string, string];

const link = (
  id: string,
  title: string,
  dates: PassageEventView['dates'],
  extra: Partial<PassageEventView> = {},
): PassageEventView => ({
  relation: 'revealed_during',
  note: null,
  event: { id, title },
  dates,
  ...extra,
});

const passage = (extra: Partial<PassageView> = {}): PassageView => ({
  id: '00000000-0000-4000-8000-0000000000f1',
  slug: 'quran-33-9-10',
  kind: 'quran',
  reference: { kind: 'quran', surah: 33, firstAyah: 9, lastAyah: 10 },
  referenceText: '33:9-10',
  arabic: 'يَا أَيُّهَا الَّذِينَ آمَنُوا',
  transliteration: null,
  translation: 'You who believe',
  events: [],
  era: null,
  ...extra,
});

const when = (view: PassageView, showNotes = false) =>
  renderToStaticMarkup(<PassageWhen release={3} passage={view} showNotes={showNotes} />);

describe('when a passage was revealed or said', () => {
  it('lists the events in the order given, each with how it is tied and its dates in both calendars', () => {
    const html = when(
      passage({
        events: [
          link(A, 'Battle of the Trench', { ah: '5 AH', ce: '627 CE' }),
          link(B, 'The treaty', { ah: '6 AH', ce: '628 CE' }, { relation: 'about' }),
        ],
      }),
    );
    expect(html.indexOf('Battle of the Trench')).toBeLessThan(html.indexOf('The treaty'));
    expect(html).toContain(`<a href="/r/3/events/${A}">`);
    expect(html).toContain('Revealed during');
    expect(html).toContain('About');
    // Both calendars are in the page; the reader's display settings choose which one shows.
    expect(html).toContain('<span class="date-ah">5 AH</span><span class="date-ce">627 CE</span>');
  });

  it('shows an event with no dates as undated, never as a date', () => {
    const html = when(
      passage({
        events: [
          link(A, 'Battle of the Trench', { ah: '5 AH', ce: '627 CE' }),
          link(C, 'An event', null),
        ],
      }),
    );
    const undated = html.slice(html.indexOf('An event')).split('</li>')[0] ?? '';
    expect(undated).toContain('Undated');
    expect(undated).not.toContain('date-ah');
    expect(undated).not.toContain('date-ce');
  });

  it('lists one event once for each way the passage is tied to it', () => {
    const html = when(
      passage({
        events: [
          link(A, 'Battle of the Trench', { ah: '5 AH', ce: '627 CE' }),
          link(A, 'Battle of the Trench', { ah: '5 AH', ce: '627 CE' }, { relation: 'about' }),
        ],
      }),
    );
    expect(html.match(/Battle of the Trench/g)).toHaveLength(2);
  });

  it('shows the note on a link only where notes are asked for', () => {
    const view = passage({
      events: [link(A, 'Battle of the Trench', null, { note: 'The ditch' })],
    });
    expect(when(view)).not.toContain('The ditch');
    expect(when(view, true)).toContain('The ditch');
  });

  it('says the phase a passage is placed in, linked to its event when the release has it', () => {
    const placed = passage({
      era: { key: 'meccan-phase', name: 'Meccan phase', event: { id: ERA, title: 'Meccan years' } },
    });
    expect(when(placed)).toContain(`<a href="/r/3/events/${ERA}">Revealed in the Meccan phase</a>`);
    const bare = passage({
      kind: 'hadith',
      era: { key: 'medinan-phase', name: 'Medinan phase', event: null },
    });
    expect(when(bare)).toContain('Said in the Medinan phase');
    expect(when(bare)).not.toContain('<a ');
  });

  it('says a passage with neither events nor a phase is not yet placed', () => {
    expect(when(passage())).toContain('Not yet placed in time');
  });
});

describe('the passages of a surah or a collection', () => {
  it('draws the Arabic in Arabic type, right to left and isolated, apart from the English', () => {
    const html = renderToStaticMarkup(<PassageList release={3} passages={[passage()]} />);
    expect(html).toMatch(/<p class="[^"]*" dir="rtl"><bdi lang="ar" dir="rtl" class="[^"]*">يَا/);
    expect(html).toContain('You who believe');
    expect(html).toContain('href="/r/3/passages/00000000-0000-4000-8000-0000000000f1"');
  });
});

describe('the list of surahs', () => {
  it('links a surah only when it has a passage, and says how many', () => {
    const html = renderToStaticMarkup(
      <SurahList
        release={3}
        surahs={QURAN_SURAHS.map((surah) => ({
          ...surah,
          passageCount: surah.number === 33 ? 1 : surah.number === 8 ? 5 : 0,
        }))}
      />,
    );
    expect(html.match(/<a /g)).toHaveLength(2);
    expect(html).toContain('href="/r/3/quran/33"');
    expect(html).toContain('href="/r/3/quran/8"');
    expect(html).toContain('5 verses tied to events');
    expect(html.match(/No verse yet/g)).toHaveLength(112);
  });
});
