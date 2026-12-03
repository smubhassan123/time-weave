import { describe, expect, it } from 'vitest';

import { focusOrder } from './focus-order';
import { layoutWeave } from './layout';
import { crossingOf, eventAtLine, eventsOnLine, nearestEvents, stepTarget } from './reading-line';
import { between, comparison, day, event, exact, id } from './testing/builders';

const MEETING = 10;
const COUNCIL = 11;
const OFFICE = 12;
const SHARED = 13;
const FEAST = 14;

const world = comparison({
  lives: [
    { n: 1, born: between(-50, -49), died: between(440, 470) },
    { n: 2, born: between(-40, -39), died: between(460, 461) },
  ],
  events: [
    event({ n: MEETING, title: 'The meeting', start: exact(100) }),
    event({ n: COUNCIL, title: 'The council', start: between(190, 215) }),
    event({
      n: OFFICE,
      title: 'The office',
      kind: 'duration',
      displayClass: 'tenure',
      start: between(120, 140),
      end: between(160, 180),
    }),
    event({ n: SHARED, title: 'The treaty', start: exact(300) }),
    event({
      n: FEAST,
      title: 'The feast',
      kind: 'duration',
      displayClass: 'event',
      start: exact(400),
      end: exact(420),
    }),
  ],
  parts: [
    [1, MEETING],
    [1, COUNCIL],
    [2, OFFICE],
    [1, SHARED],
    [2, SHARED],
    [2, FEAST],
  ],
});
const layout = layoutWeave(world, new Set(), { zoom: 90 });
const order = focusOrder(layout.marks);
const at = (days: number) => layout.scale.toPx(day(days));
const markOf = (n: number) => order.find((mark) => mark.eventId === id(n));
const titles = (marks: readonly { title: string }[]) => marks.map((mark) => mark.title);

describe('crossingOf', () => {
  it('is for certain on a known day and nowhere off the drawn mark', () => {
    const meeting = markOf(MEETING);
    expect(meeting && crossingOf(meeting, at(100))).toBe('definitely');
    expect(meeting && crossingOf(meeting, at(100) + 80)).toBeNull();
    expect(meeting && crossingOf(meeting, at(100) - 80)).toBeNull();
  });

  it('is only possible within a window that does not settle the day', () => {
    const council = markOf(COUNCIL);
    expect(council && crossingOf(council, at(200))).toBe('possibly');
  });

  it('is for certain inside the solid core of a span with uncertain ends, and possible in its hatched ends', () => {
    const office = markOf(OFFICE);
    expect(office?.mark.shape).toBe('uncertain-span');
    expect(office && crossingOf(office, at(150))).toBe('definitely');
    expect(office && crossingOf(office, at(125))).toBe('possibly');
    expect(office && crossingOf(office, at(175))).toBe('possibly');
  });

  it('is for certain anywhere in a span known to the day at both ends', () => {
    const feast = markOf(FEAST);
    expect(feast?.mark.shape).toBe('span');
    expect(feast && crossingOf(feast, at(410))).toBe('definitely');
  });
});

describe('eventsOnLine', () => {
  it('lists each event once, even one that two lives share, and says how it crosses', () => {
    expect(eventsOnLine(order, at(300)).map((on) => [on.mark.title, on.crossing])).toEqual([
      ['The treaty', 'definitely'],
    ]);
    expect(order.filter((mark) => mark.title === 'The treaty')).toHaveLength(2);
  });

  it('lists the events in the order of the page when several cross', () => {
    const crowded = comparison({
      lives: [{ n: 1, born: between(-50, -49), died: between(440, 470) }],
      events: [
        event({ n: 20, title: 'On the day', start: exact(150) }),
        event({ n: 21, title: 'Around then', start: between(100, 200) }),
      ],
      parts: [
        [1, 20],
        [1, 21],
      ],
    });
    const crowdedLayout = layoutWeave(crowded, new Set(), { zoom: 90 });
    const crowdedOrder = focusOrder(crowdedLayout.marks);
    const on = eventsOnLine(crowdedOrder, crowdedLayout.scale.toPx(day(150)));
    expect(on.map((entry) => [entry.mark.title, entry.crossing])).toEqual([
      ['Around then', 'possibly'],
      ['On the day', 'definitely'],
    ]);
    expect(titles(eventsOnLine(order, at(150)).map((entry) => entry.mark))).toEqual(['The office']);
    expect(eventsOnLine(order, at(250))).toEqual([]);
  });

  it('shows an uncertain event crossing as possibly, never as on the line', () => {
    expect(eventsOnLine(order, at(200)).map((on) => [on.mark.title, on.crossing])).toEqual([
      ['The council', 'possibly'],
    ]);
  });
});

describe('nearestEvents and eventAtLine', () => {
  it('finds the closest event above and below a line with nothing on it', () => {
    const { above, below } = nearestEvents(order, at(250));
    expect(above?.title).toBe('The council');
    expect(below?.title).toBe('The treaty');
  });

  it('has nothing above before the first event and nothing below after the last', () => {
    expect(nearestEvents(order, at(0)).above).toBeNull();
    expect(nearestEvents(order, at(0)).below?.title).toBe('The meeting');
    expect(nearestEvents(order, at(1000)).below).toBeNull();
    expect(nearestEvents(order, at(1000)).above?.title).toBe('The feast');
  });

  it('gives the card the event on the line, else the nearer one, above on a tie', () => {
    expect(eventAtLine(order, at(300))).toMatchObject({ place: 'definitely' });
    expect(eventAtLine(order, at(200))).toMatchObject({ place: 'possibly' });
    expect(eventAtLine(order, at(280))).toMatchObject({ place: 'below' });
    expect(eventAtLine(order, at(1000))).toMatchObject({ place: 'above' });
    expect(eventAtLine([], at(0))).toBeNull();
  });
});

describe('stepTarget: Earlier and Later walk one event at a time', () => {
  const walk = (from: number, direction: 1 | -1) => {
    const seen: string[] = [];
    let y = at(from);
    let pinned: string | null = null;
    for (let step = 0; step < 10; step += 1) {
      const next = stepTarget(order, y, direction, pinned);
      if (next === null) {
        break;
      }
      seen.push(next.title);
      pinned = next.eventId;
      y = (next.y0 + next.y1) / 2;
    }
    return seen;
  };

  it('goes later through every event in time order, then stops', () => {
    expect(walk(0, 1)).toEqual([
      'The meeting',
      'The office',
      'The council',
      'The treaty',
      'The feast',
    ]);
  });

  it('goes earlier through every event in the reverse order, then stops', () => {
    expect(walk(1000, -1)).toEqual([
      'The feast',
      'The treaty',
      'The council',
      'The office',
      'The meeting',
    ]);
  });

  it('steps from the event the line was put on, not from where its hatched edge reaches', () => {
    const council = markOf(COUNCIL);
    expect(council).toBeDefined();
    const y = (council?.y0 ?? 0) + 1;
    expect(stepTarget(order, y, 1, id(COUNCIL))?.title).toBe('The treaty');
    expect(stepTarget(order, y, -1, id(COUNCIL))?.title).toBe('The office');
  });

  it('steps from the line itself when nothing was picked: past the events on it, or to the nearest', () => {
    expect(stepTarget(order, at(300), -1, null)?.title).toBe('The council');
    expect(stepTarget(order, at(300), 1, null)?.title).toBe('The feast');
    expect(stepTarget(order, at(250), -1, null)?.title).toBe('The council');
    expect(stepTarget(order, at(250), 1, null)?.title).toBe('The treaty');
  });

  it('ignores an event that is no longer on the line', () => {
    expect(stepTarget(order, at(250), 1, id(MEETING))?.title).toBe('The treaty');
  });
});
