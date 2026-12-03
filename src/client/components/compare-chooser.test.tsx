import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { MAX_SELECTED_ENTITIES } from '@/shared/model';

import { CompareChooser, togglePick, weaveTogether } from './compare-chooser';
import type { CompareChooserProps, CompareLife } from './compare-chooser';

const life = (id: string, extra: Partial<CompareLife> = {}): CompareLife => ({
  id,
  name: id.toUpperCase(),
  arabic: undefined,
  honorific: undefined,
  role: null,
  shared: null,
  ...extra,
});

const props: CompareChooserProps = {
  release: 3,
  inView: [life('ali', { arabic: 'علي' })],
  event: { id: 'badr', title: 'Battle of Badr' },
  fromEvent: { choices: [life('abu', { role: 'Companion' })], more: 4 },
  sharedMost: { name: 'ALI', choices: [life('abu', { shared: 3 }), life('carol', { shared: 1 })] },
  zoom: 40,
};

describe('togglePick', () => {
  it('adds a life after the ones picked, and takes it off when it is picked again', () => {
    expect(togglePick(['a'], 'b')).toEqual(['a', 'b']);
    expect(togglePick(['a', 'b'], 'a')).toEqual(['b']);
  });
});

describe('weaveTogether', () => {
  it('keeps the lives in view first, and the cursor and zoom with them', () => {
    expect(weaveTogether(props, ['abu'])).toEqual({
      href: '/r/3/weave?entities=ali,abu&mode=lanes&zoom=40&cursor=event:badr',
      count: 2,
      full: false,
    });
  });

  it('leaves out the cursor and zoom it was not given', () => {
    expect(weaveTogether({ ...props, event: null, zoom: null }, []).href).toBe(
      '/r/3/weave?entities=ali&mode=lanes',
    );
  });

  it('says when a weave would hold more lives than it can', () => {
    const many = Array.from({ length: MAX_SELECTED_ENTITIES }, (_, n) => `p${String(n)}`);
    expect(weaveTogether(props, many).full).toBe(true);
    expect(weaveTogether(props, many.slice(1)).full).toBe(false);
  });
});

describe('CompareChooser', () => {
  const html = renderToStaticMarkup(<CompareChooser {...props} />);

  it('shows each life to pick as a checkbox that is off at first, with what it did or shared', () => {
    expect(html.match(/role="checkbox" aria-checked="false"/g)).toHaveLength(3);
    expect(html).toContain('aria-label="Include ABU"');
    expect(html).toContain('Companion');
    expect(html).toContain('3 shared events');
    expect(html).toContain('1 shared event<');
    expect(html).toContain('and 4 more in this event');
  });

  it('waits to weave until a life is picked, and can always go back', () => {
    expect(html).toContain('disabled');
    expect(html).toContain('Weave 1 life<');
    expect(html).toContain(
      'href="/r/3/weave?entities=ali&amp;mode=lanes&amp;zoom=40&amp;cursor=event:badr"',
    );
  });

  it('isolates the Arabic of a life in view', () => {
    expect(html).toContain('<bdi lang="ar" dir="rtl"');
  });

  it('says so when no one else is named in the event or shares with the life', () => {
    const empty = renderToStaticMarkup(
      <CompareChooser
        {...props}
        fromEvent={{ choices: [], more: 0 }}
        sharedMost={{ name: 'ALI', choices: [] }}
      />,
    );
    expect(empty).toContain('No one else is named in this event.');
    expect(empty).toContain('ALI has no events in common with anyone else yet.');
  });
});
