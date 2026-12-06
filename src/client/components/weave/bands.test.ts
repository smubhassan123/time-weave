import { describe, expect, it } from 'vitest';

import { bandPlacements, momentWindow, passagesInWindow, windowsOverlap } from './bands';
import { between, day, event, exact, id, passage, weavePassages } from './testing/builders';

const trench = event({ n: 1, title: 'The Battle of the Trench', start: between(1440, 1470) });
const badr = event({ n: 2, title: 'The Battle of Badr', start: exact(600) });
const unknown = event({ n: 3, title: 'Sometime', start: between(null, null) });
const medinan = event({
  n: 4,
  title: 'The Medinan period',
  kind: 'duration',
  displayClass: 'period',
  start: between(354, 360),
  end: between(3000, 3010),
});
const events = [trench, badr, unknown, medinan];

const ahzab = passage(10, '33:9-10', { eventNs: [1] });
const anfal = passage(11, '8:1-4', { eventNs: [2, 1] });
const jumuah = passage(12, '62:9', { eraN: 4 });
const nowhere = passage(13, '99:1', { eventNs: [3] });
const hadith = passage(14, 'Bukhari 1', { kind: 'hadith', eventNs: [2] });
const all = weavePassages({
  passages: [ahzab, anfal, jumuah, nowhere, hadith],
  events,
});

describe('which passages a band places', () => {
  it('has a point for each passage and each event it was revealed during, in the Quran’s band', () => {
    const { points, eras } = bandPlacements(all, 'revelation');
    expect(points.map(({ key }) => key)).toEqual([
      `${id(10)}:${id(1)}`,
      `${id(11)}:${id(2)}`,
      `${id(11)}:${id(1)}`,
      `${id(13)}:${id(3)}`,
    ]);
    expect(eras).toEqual([{ eventId: id(4), name: 'Medinan phase', passages: [jumuah] }]);
  });

  it('keeps hadith to the hadith band', () => {
    const { points, eras } = bandPlacements(all, 'hadith');
    expect(points.map(({ passage: held }) => held.referenceText)).toEqual(['Bukhari 1']);
    expect(eras).toEqual([]);
  });
});

describe('whether two windows share a moment', () => {
  it('is yes when they cross, and no when one ends before the other starts', () => {
    expect(windowsOverlap(between(0, 10), between(5, 20))).toBe(true);
    expect(windowsOverlap(between(0, 10), between(11, 20))).toBe(false);
    expect(windowsOverlap(between(11, 20), between(0, 10))).toBe(false);
  });

  it('counts a shared edge only when both sides include it', () => {
    expect(windowsOverlap(between(0, 10), between(10, 20))).toBe(false);
    expect(windowsOverlap(exact(10), between(10, 20))).toBe(true);
    expect(windowsOverlap(between(0, 10), exact(10))).toBe(false);
    expect(windowsOverlap(exact(10), exact(10))).toBe(true);
  });

  it('lets an open side run on, as the event is drawn', () => {
    expect(windowsOverlap(between(50, null), between(100, 101))).toBe(true);
    expect(windowsOverlap(between(null, 50), between(100, 101))).toBe(false);
    expect(windowsOverlap(between(null, null), between(100, 101))).toBe(true);
  });
});

describe('the window the reading line asks about', () => {
  it('is the extent of the event it is on, or nothing for an event with no timing', () => {
    expect(momentWindow({ kind: 'event', eventId: id(1) }, events)).toEqual(between(1440, 1470));
    expect(momentWindow({ kind: 'event', eventId: id(3) }, events)).toBeNull();
    expect(momentWindow({ kind: 'event', eventId: id(99) }, events)).toBeNull();
  });

  it('is the day for a date, and the span for a year', () => {
    expect(momentWindow({ kind: 'instant', at: day(100) }, events)).toEqual(between(100, 101));
    expect(momentWindow({ kind: 'span', from: day(0), to: day(354) }, events)).toEqual(
      between(0, 354),
    );
  });
});

describe('the passages a moment holds', () => {
  const at = (from: number, to: number) => passagesInWindow(all, between(from, to));
  const references = (from: number, to: number) => at(from, to).map((each) => each.referenceText);

  it('lists those revealed or said at an event whose window the moment meets', () => {
    expect(references(1450, 1451)).toEqual(['33:9-10', '8:1-4', '62:9']);
    expect(at(1450, 1451)[0]).toMatchObject({ id: id(10), placedAt: 'The Battle of the Trench' });
  });

  it('lists a passage once, at the first of its events that the moment meets', () => {
    expect(at(600, 601).map(({ id: held, placedAt }) => [held, placedAt])).toEqual([
      [id(11), 'The Battle of Badr'],
      [id(12), 'Medinan phase'],
      [id(14), 'The Battle of Badr'],
    ]);
  });

  it('lists the passages placed in an era while the moment is in the era, and not before', () => {
    expect(references(1000, 1001)).toContain('62:9');
    expect(references(100, 101)).toEqual([]);
    expect(at(1000, 1001).find((each) => each.id === id(12))?.placedAt).toBe('Medinan phase');
  });

  it('lists nothing at an event the release cannot place', () => {
    expect(references(5000, 5001)).toEqual([]);
    expect(references(0, 5000)).not.toContain('99:1');
  });
});
