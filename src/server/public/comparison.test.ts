import { beforeAll, describe, expect, it } from 'vitest';

import { comparisonResponseSchema } from '@/shared/model';

import { getComparison } from './comparison';
import type { ComparisonRequest } from './comparison';
import { encodeCursor } from './cursor';
import {
  ABU_BAKR,
  ALI,
  ALI_LIFE,
  BADR,
  CAROL,
  CAROL_LIFE,
  HIJRA,
  PERIOD,
  UNKNOWN_A,
  UNKNOWN_B,
  UNKNOWN_C,
  UNKNOWN_D,
  createScenario,
} from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const request = (
  entities: string[],
  extra: Partial<ComparisonRequest> = {},
): ComparisonRequest => ({
  entities,
  from: undefined,
  to: undefined,
  mode: 'lanes',
  cursor: undefined,
  ...extra,
});
const compare = async (entities: string[], extra: Partial<ComparisonRequest> = {}) =>
  comparisonResponseSchema.parse(
    await getComparison(scenario.deps, scenario.release, request(entities, extra)),
  );

describe('a comparison', () => {
  it('has a lane per selected life, in the order selected, in either mode', async () => {
    const lanes = await compare([ABU_BAKR, ALI]);
    expect(lanes.release).toBe(1);
    expect(lanes.lanes.map((lane) => lane.entityId)).toEqual([ABU_BAKR, ALI]);
    expect(lanes.axis).toEqual({
      unit: 'second',
      policyVersion: '1',
      displayCalendars: ['hijri', 'ce'],
    });
    const merged = await compare([ABU_BAKR, ALI], { mode: 'merged' });
    expect(merged.lanes).toEqual(lanes.lanes);
    expect(merged.events).toEqual(lanes.events);
  });

  it('lists each shared event once, with its lives’ participations as headlines and never a narrative', async () => {
    const comparison = await compare([ALI, ABU_BAKR]);
    const ids = comparison.events.map((event) => event.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(HIJRA);
    const atHijra = comparison.participations.filter((mark) => mark.eventId === HIJRA);
    expect(atHijra.map((mark) => mark.role).sort()).toEqual(['companion', 'stayed-behind']);
    expect(atHijra.find((mark) => mark.role === 'stayed-behind')?.roleLabel).toBe(
      'Stayed behind in Mecca',
    );
    expect(atHijra.find((mark) => mark.role === 'companion')?.roleLabel).toBe('Companion');
    expect(JSON.stringify(comparison)).not.toContain('narrative');
    expect(JSON.stringify(comparison)).not.toContain('displayDate');
  });

  it('leaves every other event’s timing as it is when a life is added', async () => {
    const alone = await compare([ALI]);
    const together = await compare([ALI, ABU_BAKR]);
    const timingOf = (comparison: typeof alone) =>
      new Map(comparison.events.map((event) => [event.id, event.timing]));
    const before = timingOf(alone);
    expect(before.size).toBeGreaterThan(0);
    for (const [id, timing] of before) {
      expect(timingOf(together).get(id)).toEqual(timing);
    }
    // The second life adds its own lifespan; nothing it adds moves a bound of the first.
    expect(together.events.length).toBeGreaterThan(alone.events.length);
  });

  it('keeps events outside the viewport out, and constraining events inside the release’s answer', async () => {
    const early = await compare([ALI, ABU_BAKR], { from: '0', to: '50' });
    expect(early.events.map((event) => event.id)).not.toContain(HIJRA);
    const around = await compare([ALI, ABU_BAKR], { from: '90', to: '110' });
    const hijra = around.events.find((event) => event.id === HIJRA);
    // Badr was dated by its order after the Hijra, which is outside the viewport's selection.
    expect(hijra?.timing.start).toMatchObject({ lower: '100', upper: '100' });
    expect(around.events.map((event) => event.id)).toContain(BADR);
  });

  it('never includes an event with no calendar bound at all; it is unplaced', async () => {
    const comparison = await compare([CAROL]);
    const ids = comparison.events.map((event) => event.id);
    for (const unplaced of [CAROL_LIFE, UNKNOWN_A, UNKNOWN_B, UNKNOWN_C, UNKNOWN_D]) {
      expect(ids).not.toContain(unplaced);
    }
    expect(comparison.participations).toEqual([]);
    expect(comparison.lanes.map((lane) => lane.entityId)).toEqual([CAROL]);
  });

  it('adds the period bands overlapping the viewport', async () => {
    const comparison = await compare([ALI]);
    expect(comparison.periods).toEqual([{ id: PERIOD, eventId: PERIOD }]);
    expect(comparison.events.map((event) => event.id)).toContain(PERIOD);
  });

  it('says what is known about the order of overlapping events of one component', async () => {
    const { orderSummary } = await compare([ALI, ABU_BAKR]);
    expect(orderSummary[`${HIJRA}.start,${BADR}.start`]).toBe('before');
    // An unknown order has no key: the reader treats an absent pair as unknown.
    const answers = Object.values(orderSummary);
    expect(answers.every((answer) => answer !== 'unknown')).toBe(true);
  });

  it('adds what the date rules say beside the bounds, only for the events shown', async () => {
    const comparison = await compare([ALI, ABU_BAKR]);
    // The Hijra has a date of its own, given at day precision; nothing here is a bound.
    expect(comparison.dateNotes[HIJRA]).toEqual({ precision: 'day', approximate: [], pending: [] });
    expect(
      Object.keys(comparison.dateNotes).every((id) => comparison.events.some((e) => e.id === id)),
    ).toBe(true);
    // Badr is dated only by its order after the Hijra: it has no date of its own to describe.
    expect(comparison.dateNotes[BADR]).toBeUndefined();
    const early = await compare([ALI, ABU_BAKR], { from: '0', to: '50' });
    expect(early.dateNotes).toEqual({});
  });

  it('is not found for a life the release does not pin', async () => {
    await expect(
      getComparison(scenario.deps, scenario.release, request([ALI, HIJRA])),
    ).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('a comparison paged by cursor', () => {
  it('pages the events by cursor and never drops one', async () => {
    const entities = [ALI, ABU_BAKR];
    const all = await compare(entities);
    expect(all.nextCursor).toBeNull();
    const ids: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const page = comparisonResponseSchema.parse(
        await getComparison(scenario.deps, scenario.release, request(entities, { cursor }), 3),
      );
      // The period bands come with every page; the page's own events are the others.
      ids.push(...page.events.filter((event) => event.displayClass !== 'period').map((e) => e.id));
      cursor = page.nextCursor ?? undefined;
      pages += 1;
    } while (cursor !== undefined);
    const expected = all.events.filter((event) => event.displayClass !== 'period').map((e) => e.id);
    expect(pages).toBeGreaterThan(1);
    expect(ids).toEqual(expected);
  });

  it('refuses a cursor from another selection, mode, window, release, or key', async () => {
    const scope = (entities: string[], mode: string, from = '', to = '') =>
      `comparison:${entities.join(',')}:${mode}:${from}:${to}`;
    const make = (key: Buffer, release: number, scopeText: string) =>
      encodeCursor(key, {
        release,
        scope: scopeText,
        position: { bound: null, eventId: ALI_LIFE },
      });
    const good = make(scenario.deps.cursorKey, 1, scope([ALI], 'lanes'));
    expect((await compare([ALI], { cursor: good })).events.length).toBeGreaterThanOrEqual(0);

    for (const bad of [
      make(scenario.deps.cursorKey, 1, scope([ALI, ABU_BAKR], 'lanes')),
      make(scenario.deps.cursorKey, 1, scope([ALI], 'merged')),
      make(scenario.deps.cursorKey, 1, scope([ALI], 'lanes', '0', '10')),
      make(scenario.deps.cursorKey, 2, scope([ALI], 'lanes')),
      make(Buffer.from('another key'), 1, scope([ALI], 'lanes')),
      `${good}x`,
      'nonsense',
    ]) {
      await expect(compare([ALI], { cursor: bad })).rejects.toMatchObject({ code: 'bad_request' });
    }
  });

  it('continues after the event the cursor names, in time order, event id breaking ties', async () => {
    const all = await compare([ALI, ABU_BAKR]);
    const middle = all.events[2];
    if (middle === undefined) {
      throw new Error('expected events');
    }
    const cursor = encodeCursor(scenario.deps.cursorKey, {
      release: 1,
      scope: `comparison:${ALI},${ABU_BAKR}:lanes::`,
      position: { bound: middle.timing.start.lower, eventId: middle.id },
    });
    const rest = await compare([ALI, ABU_BAKR], { cursor });
    expect(rest.events.map((event) => event.id)).not.toContain(middle.id);
    expect(rest.events.length).toBeLessThan(all.events.length);
  });
});
