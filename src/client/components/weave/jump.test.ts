import { describe, expect, it } from 'vitest';

import { labelDateYears } from '@/shared/calendar';

import { fold, parseJump } from './jump';
import type { JumpEvent } from './jump';

const events: readonly JumpEvent[] = [
  { eventId: 'hijra', title: 'The Hijra' },
  { eventId: 'badr', title: 'The Battle of Badr' },
  { eventId: 'badr-after', title: 'Badr: the captives' },
  { eventId: 'uhud', title: 'The Battle of Uḥud' },
  { eventId: 'ali', title: 'Birth of ʿAlī' },
];

const year = (input: string) => {
  const target = parseJump(input, events, 'ah');
  return target.kind === 'year'
    ? { label: target.label, years: labelDateYears(target.window) }
    : target;
};

describe('parseJump: years', () => {
  it('reads a year AH, and the whole year is the target', () => {
    expect(year('5 AH')).toEqual({ label: '5 AH', years: { ah: '5 AH', ce: '626–627 CE' } });
    expect(year('5 ah')).toEqual(year('5 AH'));
    expect(year('AH 5')).toEqual(year('5 AH'));
  });

  it('reads a bare number as a year of the era it is given', () => {
    expect(year('5')).toEqual(year('5 AH'));
    expect(parseJump('625', events, 'ce')).toMatchObject({ kind: 'year', label: '625 CE' });
    expect(parseJump('625', events, 'ah')).toMatchObject({ kind: 'year', label: '625 AH' });
    expect(parseJump('625 AH', events, 'ce')).toMatchObject({ label: '625 AH' });
  });

  it('reads a year CE, or AD', () => {
    expect(year('625 CE')).toEqual({ label: '625 CE', years: { ah: '3–4 AH', ce: '625 CE' } });
    expect(year('625 AD')).toEqual(year('625 CE'));
  });

  it('reads a year BCE as the year before 1 CE counts it', () => {
    expect(year('44 BCE')).toMatchObject({ label: '44 BCE', years: { ce: '44 BCE' } });
    expect(year('44 bc')).toEqual(year('44 BCE'));
  });

  it('does not read a year that is out of range or has no such calendar', () => {
    expect(parseJump('0 CE', events, 'ah')).toEqual({ kind: 'none' });
    expect(parseJump('99999 AH', events, 'ah')).toEqual({ kind: 'none' });
    expect(parseJump('5 AM', events, 'ah')).toEqual({ kind: 'none' });
  });
});

describe('parseJump: event names', () => {
  it('finds an event by part of its name, without case', () => {
    expect(parseJump('battle of badr', events, 'ah')).toEqual({
      kind: 'event',
      eventId: 'badr',
      title: 'The Battle of Badr',
    });
    expect(parseJump('Badr', events, 'ah')).toMatchObject({ eventId: 'badr-after' });
    expect(parseJump('  hijra ', events, 'ah')).toMatchObject({ eventId: 'hijra' });
  });

  it('finds a name typed without its marks, and a name with them', () => {
    expect(parseJump('Uhud', events, 'ah')).toMatchObject({ eventId: 'uhud' });
    expect(parseJump('Uḥud', events, 'ah')).toMatchObject({ eventId: 'uhud' });
    expect(parseJump('Ali', events, 'ah')).toMatchObject({ eventId: 'ali' });
    expect(parseJump('ʿAlī', events, 'ah')).toMatchObject({ eventId: 'ali' });
  });

  it('prefers the same words, then a title that starts with them, then a word of it, then any part', () => {
    const more: readonly JumpEvent[] = [
      { eventId: 'part', title: 'The antipilgrim camp' },
      { eventId: 'word', title: 'The great pilgrim of 9 AH' },
      { eventId: 'start', title: 'Pilgrim and guide' },
      { eventId: 'whole', title: 'Pilgrim' },
    ];
    expect(parseJump('pilgrim', more, 'ah')).toMatchObject({ eventId: 'whole' });
    expect(parseJump('pilgrim', more.slice(0, 3), 'ah')).toMatchObject({ eventId: 'start' });
    expect(parseJump('pilgrim', more.slice(0, 2), 'ah')).toMatchObject({ eventId: 'word' });
    expect(parseJump('pilgrim', more.slice(0, 1), 'ah')).toMatchObject({ eventId: 'part' });
    expect(parseJump('ilgrim', more, 'ah')).toMatchObject({ eventId: 'part' });
  });

  it('takes the earliest of equally good matches, which is the order the events are given in', () => {
    const twice: readonly JumpEvent[] = [
      { eventId: 'first', title: 'The Battle of Badr' },
      { eventId: 'second', title: 'The Battle of Badr' },
    ];
    expect(parseJump('Badr', twice, 'ah')).toMatchObject({ eventId: 'first' });
    expect(parseJump('Badr', [...twice].reverse(), 'ah')).toMatchObject({ eventId: 'second' });
  });

  it('is nothing for words no event has, and for nothing', () => {
    expect(parseJump('Karbala', events, 'ah')).toEqual({ kind: 'none' });
    expect(parseJump('   ', events, 'ah')).toEqual({ kind: 'none' });
    expect(parseJump('Badr', [], 'ah')).toEqual({ kind: 'none' });
  });
});

describe('fold', () => {
  it('drops case, accents, transliteration marks, and punctuation', () => {
    expect(fold('Shaʿbān 4, AH')).toBe('shaban 4 ah');
    expect(fold('Abu Bakr’s  caliphate')).toBe('abu bakrs caliphate');
  });
});
