import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { PersonEvent } from '@/shared/model';
import { strings } from '@/shared/strings';

import { eventRoute, newEventWithRoute } from './author-routes';
import { PersonEventsList } from './person-events-section';
import { timingOf } from './testing/paths';
import type { PathTimingState } from './use-path-timing';

const text = strings.author.entity.editor.events;
const PERSON = '00000000-0000-4000-8000-0000000000a1';
const BADR = '00000000-0000-4000-8000-0000000000b1';
const HIJRA = '00000000-0000-4000-8000-0000000000b2';
const DRAFT = '00000000-0000-4000-8000-0000000000b3';
const GONE = '00000000-0000-4000-8000-0000000000b4';

const event = (eventId: string, title: string, patch: Partial<PersonEvent> = {}): PersonEvent => ({
  eventId,
  title,
  readiness: 'ready',
  archived: false,
  roles: ['Commander'],
  headlines: ['Led the army'],
  missing: { headline: false, narrative: false, source: false },
  ...patch,
});

const ready: PathTimingState = {
  status: 'ready',
  timing: timingOf({
    [HIJRA]: ['-42538000000', '-42538000000'],
    [BADR]: ['-42475000000', '-42475000000'],
  }),
};

function render(events: readonly PersonEvent[], timing: PathTimingState = ready): string {
  return renderToStaticMarkup(
    <PersonEventsList entityId={PERSON} kind="person" events={events} timing={timing} />,
  );
}

describe('PersonEventsList', () => {
  it('lists the events in time order with the undated last, each opening its editor', () => {
    const html = render([
      event(DRAFT, 'A draft', { readiness: 'draft' }),
      event(BADR, 'Badr'),
      event(HIJRA, 'The Hijra', { roles: ['Companion', 'Central figure'] }),
    ]);
    const order = ['The Hijra', 'Badr', 'A draft'].map((title) => html.indexOf(`>${title}</a>`));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).toContain(`href="${eventRoute(HIJRA)}"`);
    expect(html).toContain('Companion, Central figure');
    expect(html).toContain('Led the army');
    expect(html).toContain(text.draft);
    expect(html).toContain(text.noDate);
  });

  it('says what a part is missing, and nothing for a complete one', () => {
    const html = render([
      event(BADR, 'Badr', {
        headlines: [],
        missing: { headline: true, narrative: true, source: true },
      }),
      event(HIJRA, 'The Hijra', { missing: { headline: false, narrative: true, source: false } }),
    ]);
    expect(html).toContain(
      [text.missing.headline, text.missing.narrative, text.missing.source].join(' · '),
    );
    expect(html).toContain(text.missing.narrative);
    expect(render([event(BADR, 'Badr')])).not.toContain('No headline');
  });

  it('names an archived event without a link, since it has no editor to open', () => {
    const html = render([event(GONE, 'Gone', { archived: true })]);
    expect(html).toContain('Gone');
    expect(html).toContain(text.archived);
    expect(html).not.toContain(eventRoute(GONE));
  });

  it('ends with Add events, which opens a new event with this entity in it', () => {
    const html = render([event(BADR, 'Badr')]);
    expect(html).toContain(`href="${newEventWithRoute(PERSON)}"`);
    expect(html).toContain(text.add);
    expect(html.lastIndexOf(text.add)).toBeGreaterThan(html.indexOf('Badr'));
  });

  it('says so when there are none, and still offers Add events', () => {
    const html = render([]);
    expect(html).toContain(text.empty);
    expect(html).toContain(text.add);
  });

  it('says the dates wait for the check while it has problems, and invents none', () => {
    const html = render([event(BADR, 'Badr')], { status: 'validation', timing: new Map() });
    expect(html).toContain(text.noDates);
    expect(html).not.toContain(text.noDate);
  });
});
