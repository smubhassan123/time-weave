import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { CompareChooser } from './compare-chooser';
import type { CompareChooserProps, CompareLife } from './compare-chooser';

const life = (id: string, extra: Partial<CompareLife> = {}): CompareLife => ({
  id,
  name: id.toUpperCase(),
  arabic: undefined,
  honorific: undefined,
  entityType: 'person' as const,
  honorificKey: null,
  avatarKey: null,
  role: null,
  shared: null,
  ...extra,
});
const listed = (id: string, arabic?: string) => ({
  id,
  name: id.toUpperCase(),
  arabic,
  aliases: [],
  honorific: undefined,
  entityType: 'person' as const,
  honorificKey: null,
  avatarKey: null,
  events: 5,
  lifespan: null,
});

const props: CompareChooserProps = {
  release: 3,
  lives: [listed('ali', 'علي'), listed('abu'), listed('carol'), listed('dave')],
  inView: [life('ali', { arabic: 'علي' })],
  picked: [],
  event: { id: 'badr', title: 'Battle of Badr' },
  fromEvent: { choices: [life('abu', { role: 'Companion' })], more: 4 },
  sharedMost: { name: 'ALI', choices: [life('abu', { shared: 3 }), life('carol', { shared: 1 })] },
  zoom: 40,
};

describe('CompareChooser', () => {
  const html = renderToStaticMarkup(<CompareChooser {...props} />);

  it('has a search box, and the lives in view as chips', () => {
    expect(html).toContain('type="search"');
    expect(html).toContain('Already in your view');
    expect(html).toContain('Weave in beside ALI');
  });

  it('shows each life to pick as a checkbox that is off at first, with what it did or shared', () => {
    expect(html.match(/role="checkbox" aria-checked="false"/g)).toHaveLength(3);
    expect(html).toContain('aria-label="Include ABU"');
    expect(html).toContain('Companion');
    expect(html).toContain('3 shared events');
    expect(html).toContain('1 shared event<');
    expect(html).toContain('In the event you were reading');
    expect(html).toContain('Shared the most with ALI');
  });

  it('draws a bar for each life that shares events, the longest one full', () => {
    expect(html).toContain('style="width:100%"');
    expect(html).toContain('style="width:33%"');
  });

  it('links to everyone in the event, counting the lives not listed', () => {
    expect(html).toContain('All 5 others in Battle of Badr');
    expect(html).toContain('href="/r/3/events/badr/people?life=ali"');
  });

  it('waits to weave until a life is picked, and can always go back', () => {
    expect(html).toContain('disabled');
    expect(html).toContain('Weave 1 life<');
    expect(html).toContain('The weave opens at Battle of Badr, where you left off');
    expect(html).toContain(
      'href="/r/3/weave?entities=ali&amp;mode=lanes&amp;zoom=40&amp;cursor=event:badr"',
    );
  });

  it('opens with the lives of the link already picked, and the weave ready', () => {
    const picked = renderToStaticMarkup(<CompareChooser {...props} picked={['abu']} />);
    expect(picked).toContain('aria-checked="true"');
    expect(picked).toContain('Weave 2 lives together');
    expect(picked).toContain(
      'href="/r/3/weave?entities=ali,abu&amp;mode=lanes&amp;zoom=40&amp;cursor=event:badr"',
    );
  });

  it('isolates the Arabic of a life in view', () => {
    expect(html).toContain('<bdi lang="ar" dir="rtl"');
  });

  it('says so when no one else is named in the event or shares with the life, and drops the link', () => {
    const empty = renderToStaticMarkup(
      <CompareChooser
        {...props}
        fromEvent={{ choices: [], more: 0 }}
        sharedMost={{ name: 'ALI', choices: [] }}
      />,
    );
    expect(empty).toContain('No one else is named in this event.');
    expect(empty).toContain('ALI has no events in common with anyone else yet.');
    expect(empty).not.toContain('others in');
  });

  it('leaves out the event list and the note when the link names no event', () => {
    const none = renderToStaticMarkup(<CompareChooser {...props} event={null} zoom={null} />);
    expect(none).not.toContain('In the event you were reading');
    expect(none).not.toContain('The weave opens at');
  });
});
