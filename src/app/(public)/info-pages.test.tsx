import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { titled } from '@/client/components/page-title';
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
