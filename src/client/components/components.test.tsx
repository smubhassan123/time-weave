import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { honorifics } from '@/shared/conventions';
import { strings } from '@/shared/strings';

import { ArabicText } from './arabic-text';
import { DateLabel } from './date-label';
import { DisplaySettingsButton } from './display-settings-button';
import { EntityName } from './entity-name';
import { Honorific } from './honorific';

const ISOLATE = /<bdi lang="ar" dir="rtl"[^>]*>([^<]*)<\/bdi>/g;

function isolated(html: string): string[] {
  return [...html.matchAll(ISOLATE)].map((match) => match[1] ?? '');
}

describe('ArabicText', () => {
  it('wraps Arabic in a bidi isolate', () => {
    expect(isolated(renderToStaticMarkup(<ArabicText>علي</ArabicText>))).toEqual(['علي']);
  });
});

describe('EntityName', () => {
  it('shows both forms, with the Arabic name isolated', () => {
    const html = renderToStaticMarkup(<EntityName transliteration="ʿAlī" arabic="علي" />);
    expect(html).toContain('<span class="name-latin">ʿAlī</span>');
    expect(html).toContain('class="name-arabic"');
    expect(isolated(html)).toEqual(['علي']);
  });

  it('keeps a name with no Arabic form visible when the reader chooses Arabic', () => {
    const html = renderToStaticMarkup(<EntityName transliteration="Abu Bakr" />);
    expect(html).toBe('<span class="name-latin" data-solo="">Abu Bakr</span>');
  });
});

describe('Honorific', () => {
  it('renders every form, with the ligature isolated', () => {
    const html = renderToStaticMarkup(<Honorific forms={strings.honorific.prophet} />);
    expect(isolated(html)).toEqual(['ﷺ']);
    expect(html).toContain(
      '<span class="honorific-english">peace and blessings be upon him</span>',
    );
    expect(html).toContain('<span class="honorific-abbreviation">(pbuh)</span>');
  });

  it('is one span after the name, with a phrase such as "رضي الله عنه" in one isolated run', () => {
    const html = renderToStaticMarkup(
      <>
        <EntityName transliteration="ʿUmar" arabic="عمر" />{' '}
        <Honorific forms={honorifics.companion.forms} />
      </>,
    );
    expect(html.match(/<span class="honorific">/g)).toHaveLength(1);
    // It is the last thing in the markup: a trailing span, after the whole name.
    expect(html.indexOf('class="honorific"')).toBeGreaterThan(html.lastIndexOf('name-arabic'));
    expect(html.endsWith('(ra)</span></span>')).toBe(true);
    expect(isolated(html)).toEqual(['عمر', 'رضي الله عنه']);
  });
});

describe('the honorific text in the strings', () => {
  it('is the Prophet’s forms from the conventions, which are the only definition of them', () => {
    expect(strings.honorific.prophet).toEqual(honorifics['the-prophet'].forms);
    expect(strings.settings.honorific.options).toEqual(honorifics['the-prophet'].forms);
  });
});

describe('DateLabel', () => {
  it('renders both calendars for CSS to choose between', () => {
    expect(renderToStaticMarkup(<DateLabel ah="3 Shawwāl 3 AH" ce="23 March 625 CE" />)).toBe(
      '<span class="date"><span class="date-ah">3 Shawwāl 3 AH</span>' +
        '<span class="date-ce">23 March 625 CE</span></span>',
    );
  });
});

describe('DateLabel with no Hijri words', () => {
  it('renders the CE words once, in one span, and no bracketed second date', () => {
    const html = renderToStaticMarkup(<DateLabel ah={null} ce="570 CE – 632 CE" />);
    expect(html).toBe('<span class="date">570 CE – 632 CE</span>');
    expect(html).not.toContain('date-ah');
  });
});

describe('DisplaySettingsButton', () => {
  const html = renderToStaticMarkup(
    <DisplaySettingsButton>Display settings</DisplaySettingsButton>,
  );

  it('isolates the Arabic option labels in the panel', () => {
    expect(isolated(html)).toEqual(['ﷺ', 'علي']);
  });

  it('shows the web labels for every setting as radio groups', () => {
    expect(html.match(/role="radiogroup"/g)).toHaveLength(5);
    for (const label of [
      'AH, then CE',
      'Lunar years',
      'peace and blessings be upon him',
      'Match my device',
    ]) {
      expect(html).toContain(label);
    }
  });

  it('lays out the honorific group as a list on phones, and the other groups as rows (M102)', () => {
    const layouts = [...html.matchAll(/aria-label="([^"]+)"[^>]*data-layout="(\w+)"/g)].map(
      ([, label = '', layout = '']) => `${label}: ${layout}`,
    );
    expect(layouts).toEqual([
      'Dates: row',
      'Ages: row',
      'After the Prophet’s name: list',
      'Names: row',
      'Appearance: row',
    ]);
  });

  it('lets only the chosen option into the tab order', () => {
    expect(html.match(/tabindex="0"/g)).toHaveLength(5);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(5);
  });
});
