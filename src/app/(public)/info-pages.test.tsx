import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { titled } from '@/client/components/page-title';
import canvasStyles from '@/client/components/weave/weave-canvas.module.css';
import { LEGEND_KEYS } from '@/client/components/weave/weave-legend';
import { HIJRI_DAY_TOLERANCE } from '@/shared/calendar';
import {
  PROGRESS_LIMIT,
  READ_MARKS_LIMIT,
  READER_COOKIE_NAME,
  defaultDisplaySettings,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import HowDatesWorkPage, { metadata as howDatesMetadata } from './how-dates-work/page';
import PrivacyPage, { metadata as privacyMetadata } from './privacy/page';
import SourcesAndMethodPage, { metadata as sourcesMetadata } from './sources-and-method/page';

const pages = [
  {
    name: 'how dates work',
    Page: HowDatesWorkPage,
    metadata: howDatesMetadata,
    text: strings.howDates,
  },
  {
    name: 'sources and method',
    Page: SourcesAndMethodPage,
    metadata: sourcesMetadata,
    text: strings.sourcesMethod,
  },
  { name: 'privacy', Page: PrivacyPage, metadata: privacyMetadata, text: strings.privacy },
];

describe.each(pages)('the $name page', ({ Page, metadata, text }) => {
  const html = renderToStaticMarkup(<Page />);

  it('has one h1, its title, and a heading for each section in order', () => {
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).toContain(`>${text.title}</h1>`);
    expect(html.match(/<h2[ >]/g)).toHaveLength(text.sections.length);
    expect(html).not.toMatch(/<h[3-6][ >]/);
    expect(metadata).toEqual(titled(text.title));
  });

  it('labels each section by its heading', () => {
    for (const { heading } of text.sections) {
      expect(html).toContain(`>${heading}</h2>`);
    }
    expect(html.match(/<section aria-labelledby="([^"]+)"/g)).toHaveLength(text.sections.length);
  });
});

const text = (page: { sections: readonly { blocks: readonly unknown[] }[] }) =>
  JSON.stringify(page.sections);

describe('how dates work', () => {
  const words = text(strings.howDates);

  it('says what the invariants say: ranges, missing dates, unknown order, no midpoint', () => {
    expect(words).toContain('A missing date stays missing');
    expect(words).toContain('Unknown order stays unknown');
    expect(words).toContain('No midpoint is ever shown as a date');
    expect(words).toContain('no day inside it is more probable than another');
  });

  it('states the Hijri tolerance and the defaults the code uses', () => {
    expect(HIJRI_DAY_TOLERANCE).toBe(2);
    expect(words).toContain('by two days at each end');
    expect(words).toContain('with AH first');
    expect(defaultDisplaySettings.dates).toBe('ah-ce');
    expect(words).toContain('Ages are counted in lunar years');
    expect(defaultDisplaySettings.ages).toBe('lunar');
  });
});

describe('the marks on how dates work', () => {
  const html = renderToStaticMarkup(<HowDatesWorkPage />);
  const { marks = [] } =
    strings.howDates.sections.find((section) => 'marks' in section && section.marks) ?? {};
  /** The row of the page for this mark: from its `li` to the end of it. */
  const rowOf = (name: string) => {
    const at = html.indexOf(`<b>${name}</b>`);
    return html.slice(html.lastIndexOf('<li', at), html.indexOf('</li>', at));
  };
  /** The drawings of one row, which the weave's legend draws in a `sample`. */
  const samplesIn = (row: string) => row.match(/<span class="[^"]*_sample_/g) ?? [];

  it('draws the eight marks of the Main board, each beside its words', () => {
    expect(marks.map(({ name }) => name)).toEqual([
      'Known day.',
      'Known month or year.',
      'Sometime between.',
      'After or before.',
      'A span.',
      'Span with uncertain ends.',
      'Loose beads.',
      'The reading line.',
    ]);
    for (const { name, text } of marks) {
      expect(rowOf(name), name).toContain(text);
    }
  });

  it('draws every mark with the pieces of the weave canvas, hidden from readers since the words explain it', () => {
    const piece = (name: string) =>
      rowOf(name)
        .match(/class="[^"]*"/g)
        ?.join(' ') ?? '';
    const classes = (key: keyof typeof canvasStyles) => canvasStyles[key] ?? '';
    const expected: [string, (keyof typeof canvasStyles)[]][] = [
      ['Known day.', ['mark', 'knownDay']],
      ['Known month or year.', ['mark', 'knownPeriod']],
      ['Sometime between.', ['mark', 'between']],
      ['After or before.', ['after', 'before', 'openBottom', 'openTop']],
      ['A span.', ['mark', 'span']],
      ['Span with uncertain ends.', ['uncertainSpan', 'hatch', 'core']],
      ['Loose beads.', ['undated']],
      ['The reading line.', ['line']],
    ];
    for (const [name, names] of expected) {
      for (const key of names) {
        expect(piece(name), `${name} ${String(key)}`).toContain(classes(key));
      }
      expect(rowOf(name), name).toContain('aria-hidden="true"');
    }
  });

  it('draws the pair "after or before" as two drawings, and the other marks as one', () => {
    for (const { name, samples } of marks) {
      expect(samplesIn(rowOf(name)), name).toHaveLength(samples.length);
    }
    expect(marks.find(({ name }) => name === 'After or before.')?.samples).toEqual([
      'after',
      'before',
    ]);
  });

  it('only names marks the weave knows, and the reading line', () => {
    const known: readonly string[] = [...LEGEND_KEYS, 'reading-line'];
    for (const { samples } of marks) {
      for (const key of samples) {
        expect(known).toContain(key);
      }
    }
  });
});

describe('privacy', () => {
  const words = text(strings.privacy);

  it('names the reader cookie and its limits as the code sets them', () => {
    expect(words).toContain(`named ${READER_COOKIE_NAME}`);
    expect(PROGRESS_LIMIT).toBe(10);
    expect(words).toContain('last ten lives');
    expect(words).toContain(`up to ${String(READ_MARKS_LIMIT)}`);
  });

  it('says there is no analytics and no third-party script, and what is measured and counted', () => {
    expect(words).toContain('no analytics');
    expect(words).toContain('runs no script from another company');
    expect(words).toContain('never hold an address');
    expect(words).toContain('counts requests by IP address, in the memory');
  });
});
