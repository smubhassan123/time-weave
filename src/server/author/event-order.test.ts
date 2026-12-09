import { describe, expect, it } from 'vitest';

import { createMemoryRelease } from '@/server/release/testing/memory-release';
import type { MemoryRelease } from '@/server/release/testing/memory-release';
import { endpointDateAt, span } from '@/server/release/testing/rules';
import type { TimingRule } from '@/shared/model';

import { beforeRule, entityVersion, eventVersion, id } from '../workspace/testing/builders';

import { eventOrderFrom } from './event-order';
import { authorRepositories } from './testing/author-repositories';

const [ALI, ALI_LIFE] = [id(1), id(2)] as const;
const [HIJRA, BADR, UHUD, TRUCE, SAME] = [id(10), id(11), id(12), id(13), id(14)] as const;
const [HIJRA_BEFORE_BADR, BADR_BEFORE_UHUD, BADR_WITH_SAME, ALI_AT_BADR, ALI_AT_TRUCE] = [
  id(20),
  id(21),
  id(22),
  id(30),
  id(31),
] as const;

/** The start of `a` is the start of `b`. */
const startsTogether = (a: string, b: string): TimingRule => ({
  kind: 'equality',
  eventA: { eventId: a, endpoint: 'start' },
  eventB: { eventId: b, endpoint: 'start' },
  definition: {},
  definitionSchemaVersion: 1,
  originalText: null,
  normalizationState: 'not_required',
  normalizationPolicyVersion: null,
  sourceCalendar: null,
  sourcePrecision: null,
  yearCountForm: null,
});

const participation = (entityId: string, eventId: string, roleKey: string, implied: boolean) => ({
  entityId,
  eventId,
  roleKey,
  roleLabel: null,
  headline: null,
  narrative: null,
  editorialOrder: 0,
  impliedRulesEnabled: implied,
});

/**
 * Badr comes after the Hijra and before Uhud, begins with the Same event, and is not ordered
 * against the Truce, which only shares Ali's life with it. Ali was commemorated at Badr, so his
 * life was over by then.
 */
function world(): MemoryRelease {
  const memory = createMemoryRelease();
  memory.entity(ALI, ALI_LIFE, { version: entityVersion(ALI, 'Ali') });
  for (const [eventId, title] of [
    [HIJRA, 'The Hijra'],
    [BADR, 'The Battle of Badr'],
    [UHUD, 'The Battle of Uhud'],
    [TRUCE, 'The Truce'],
    [SAME, 'The Caravan'],
  ] as const) {
    memory.event(eventId, eventVersion(eventId, title));
  }
  memory.rule(HIJRA_BEFORE_BADR, beforeRule(HIJRA, BADR));
  memory.rule(BADR_BEFORE_UHUD, beforeRule(BADR, UHUD));
  memory.rule(BADR_WITH_SAME, startsTogether(BADR, SAME));
  memory.participation(ALI_AT_BADR, participation(ALI, BADR, 'commemorated', true));
  memory.participation(ALI_AT_TRUCE, participation(ALI, TRUCE, 'participant', false));
  return memory;
}

const orderOf = (memory: MemoryRelease, eventId: string) =>
  eventOrderFrom(authorRepositories(memory), { eventId });

async function relatedOf(memory: MemoryRelease, eventId: string) {
  const order = await orderOf(memory, eventId);
  if (order.status !== 'available') {
    throw new Error(`the order is ${order.status}`);
  }
  return order.related;
}

describe('how the order of an event was worked out', () => {
  it('lists each event near it with how it stands to it, and no event twice', async () => {
    const related = await relatedOf(world(), BADR);
    expect(related.map(({ eventId, answer }) => [eventId, answer]).sort()).toEqual(
      [
        [HIJRA, 'after'],
        [UHUD, 'before'],
        [SAME, 'same_time'],
        [ALI_LIFE, 'after'],
        [TRUCE, 'unknown'],
      ].sort(),
    );
  });

  it('names the rule that puts it after one event and before another', async () => {
    const related = await relatedOf(world(), BADR);
    const hijra = related.find(({ eventId }) => eventId === HIJRA);
    const uhud = related.find(({ eventId }) => eventId === UHUD);
    expect(hijra?.rules).toContainEqual(
      expect.objectContaining({ kind: 'author', ruleId: HIJRA_BEFORE_BADR }),
    );
    expect(uhud?.rules).toEqual([
      expect.objectContaining({ kind: 'author', ruleId: BADR_BEFORE_UHUD }),
      { kind: 'momentary', eventTitle: 'The Battle of Badr' },
    ]);
    // The first line says it in the reading page's words, with the titles filled in.
    expect(uhud?.title).toBe('The Battle of Uhud');
    expect(uhud?.detail).toContain('The Battle of Uhud begins after The Battle of Badr begins');
  });

  it('chains the rules of a moment: the built-in rule that its end is its start is one of them', async () => {
    const related = await relatedOf(world(), BADR);
    const hijra = related.find(({ eventId }) => eventId === HIJRA);
    expect(hijra?.rules.map(({ kind }) => kind)).toEqual(['author', 'momentary']);
  });

  it('words the rules that make two events begin together', async () => {
    const same = (await relatedOf(world(), BADR)).find(({ eventId }) => eventId === SAME);
    expect(same?.rules).toEqual([
      expect.objectContaining({ kind: 'author', ruleId: BADR_WITH_SAME }),
    ]);
  });

  it('says a rule that follows from taking part decides the order, and names who and where', async () => {
    const life = (await relatedOf(world(), BADR)).find(({ eventId }) => eventId === ALI_LIFE);
    expect(life).toMatchObject({ title: 'Life of Ali', editor: { type: 'entity', id: ALI } });
    expect(life?.rules).toContainEqual({
      kind: 'implied',
      participationId: ALI_AT_BADR,
      entityName: 'Ali',
      eventTitle: 'The Battle of Badr',
      property: 'after_end',
      editor: { type: 'event', id: BADR },
    });
  });

  it('leaves an order no rule decides unknown, with no rule to name', async () => {
    const truce = (await relatedOf(world(), BADR)).find(({ eventId }) => eventId === TRUCE);
    expect(truce).toMatchObject({ answer: 'unknown', rules: [], editor: { type: 'event' } });
    expect(truce?.detail).toContain('no rule decides');
  });

  it('points an author rule at the editor of the open event when it names it, else of its first event', async () => {
    // Nothing links Uhud to the Hijra but that Ali took part in both: the chain runs through Badr.
    const memory = createMemoryRelease();
    memory.entity(ALI, ALI_LIFE, { version: entityVersion(ALI, 'Ali') });
    memory.event(HIJRA, eventVersion(HIJRA, 'The Hijra'));
    memory.event(BADR, eventVersion(BADR, 'The Battle of Badr'));
    memory.event(UHUD, eventVersion(UHUD, 'The Battle of Uhud'));
    memory.rule(HIJRA_BEFORE_BADR, beforeRule(HIJRA, BADR));
    memory.rule(BADR_BEFORE_UHUD, beforeRule(BADR, UHUD));
    memory.participation(id(32), participation(ALI, UHUD, 'participant', false));
    memory.participation(id(33), participation(ALI, HIJRA, 'participant', false));
    const related = await relatedOf(memory, UHUD);
    const hijra = related.find(({ eventId }) => eventId === HIJRA);
    expect(hijra?.answer).toBe('after');
    expect(hijra?.rules).toEqual([
      expect.objectContaining({
        ruleId: BADR_BEFORE_UHUD,
        subjectEventId: UHUD,
        editor: { type: 'event', id: UHUD },
      }),
      { kind: 'momentary', eventTitle: 'The Battle of Badr' },
      expect.objectContaining({
        ruleId: HIJRA_BEFORE_BADR,
        subjectEventId: HIJRA,
        editor: { type: 'event', id: HIJRA },
      }),
      { kind: 'momentary', eventTitle: 'The Hijra' },
    ]);
  });

  it('lists the events just before and just after it in the life of each person, by when they begin', async () => {
    const memory = createMemoryRelease();
    memory.entity(ALI, ALI_LIFE, { version: entityVersion(ALI, 'Ali') });
    const dated = [id(60), id(61), id(62), id(63)];
    dated.forEach((eventId, index) => {
      memory.event(eventId, eventVersion(eventId, `Event ${String(index)}`));
      memory.rule(
        id(70 + index),
        endpointDateAt(
          { eventId, endpoint: 'start' },
          span(String(index * 10), String(index * 10 + 1)),
        ),
      );
      memory.participation(id(80 + index), participation(ALI, eventId, 'participant', false));
    });
    const [, second, third, fourth] = dated;
    // The third event of the life: the second and the fourth are beside it, the first is not.
    const related = await relatedOf(memory, third ?? '');
    expect(related.map(({ eventId }) => eventId)).toEqual([second, fourth]);
    expect(related.map(({ answer }) => answer)).toEqual(['after', 'before']);
    // Dated windows decide it: each side's own date rule is the proof.
    expect(related[0]?.rules).toEqual([
      expect.objectContaining({ ruleId: id(72), editor: { type: 'event', id: third } }),
      expect.objectContaining({ ruleId: id(71), editor: { type: 'event', id: second } }),
    ]);
  });

  it('says an event with no related events has none', async () => {
    const memory = world();
    memory.event(id(40), eventVersion(id(40), 'A lone event'));
    expect(await orderOf(memory, id(40))).toEqual({ status: 'available', related: [] });
  });

  it('says a draft event is not part of the next release', async () => {
    const memory = world();
    memory.event(id(41), eventVersion(id(41), 'The Truce'), { readiness: 'draft' });
    expect(await orderOf(memory, id(41))).toEqual({ status: 'draft' });
  });

  it('is unavailable while the data has a problem or the rules contradict', async () => {
    const memory = world();
    memory.rule(id(50), endpointDateAt({ eventId: HIJRA, endpoint: 'start' }, span('0', '1')));
    memory.rule(id(51), endpointDateAt({ eventId: HIJRA, endpoint: 'start' }, span('5', '6')));
    expect(await orderOf(memory, BADR)).toEqual({ status: 'unavailable', reason: 'contradiction' });

    const invalid = world();
    invalid.event(id(41), eventVersion(id(41), 'The Truce'), { readiness: 'draft' });
    invalid.rule(id(52), beforeRule(BADR, id(41)));
    expect(await orderOf(invalid, BADR)).toEqual({ status: 'unavailable', reason: 'validation' });
  });
});
