import { beforeAll, describe, expect, it } from 'vitest';

import { eventResponseSchema, participantsResponseSchema } from '@/shared/model';

import { encodeCursor } from './cursor';
import { getEvent, getParticipants, PARTICIPANT_PAGE_SIZE } from './events';
import {
  ABU_BAKR,
  ALI,
  BADR,
  BIG,
  BIG_PARTICIPANTS,
  CAROL,
  HIJRA,
  createScenario,
} from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const event = (id: string, perspective?: string) =>
  getEvent(scenario.deps, scenario.release, id, perspective);

describe('an event', () => {
  it('is one payload with its content, its timing, and every participation', async () => {
    const response = eventResponseSchema.parse(await event(BADR));
    expect(response.release).toBe(1);
    expect(response.perspective).toBeNull();
    expect(response.event).toMatchObject({
      id: BADR,
      title: 'The Battle of Badr',
      kind: 'momentary',
    });
    expect(response.event.timing.status).toBe('lower_only');
    expect(response.event.sources.map((source) => source.title)).toEqual(['Sira']);
    expect(response.event.explanations.length).toBeGreaterThan(0);
    expect(response.participants.total).toBe(3);
    expect(
      response.participants.items.map((item) => [item.entityId === ALI ? 'ali' : 'abu', item.role]),
    ).toEqual([
      ['ali', 'witness'],
      ['abu', 'companion'],
      ['ali', 'combatant'],
    ]);
    expect(response.participants.nextCursor).toBeNull();
  });

  it('renders its body with the one shared renderer, linking mentions to the pinned release', async () => {
    const { event: shared } = await event(HIJRA);
    expect(shared.bodyHtml).toContain(`<a class="mention" href="/r/1/lives/${ALI}">`);
    expect(shared.bodyHtml?.startsWith('<p dir="auto">After ')).toBe(true);
  });

  it('puts the perspective entity first, with every role in editorial order and its narratives', async () => {
    const response = eventResponseSchema.parse(await event(BADR, ALI));
    expect(response.perspective?.entityId).toBe(ALI);
    expect(response.perspective?.participations.map((part) => part.role)).toEqual([
      'witness',
      'combatant',
    ]);
    expect(response.perspective?.participations.map((part) => part.narrativeHtml)).toEqual([
      null,
      '<p dir="auto">Ali held the line at Badr.</p>',
    ]);
    // The others follow, without the perspective's own parts.
    expect(response.participants.items.map((item) => item.entityId)).toEqual([ABU_BAKR]);
    expect(response.participants.total).toBe(1);
  });

  it('keeps the timing and shared content the same in every perspective', async () => {
    const [neutral, asAli, asAbuBakr] = await Promise.all([
      event(BADR),
      event(BADR, ALI),
      event(BADR, ABU_BAKR),
    ]);
    expect(asAli.event).toEqual(neutral.event);
    expect(asAbuBakr.event).toEqual(neutral.event);
  });

  it('is the neutral view for an entity that does not take part', async () => {
    const response = await event(HIJRA, CAROL);
    expect(response.perspective).toBeNull();
    expect(response.participants.items).toHaveLength(2);
  });

  it('is not found when the release does not pin it', async () => {
    await expect(event(CAROL)).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('the participants of an event with 300 participants', () => {
  it('loads no narrative but the perspective entity’s, and shows the others as headlines', async () => {
    scenario.narrativeRequests.length = 0;
    const response = eventResponseSchema.parse(await event(BIG, ALI));
    expect(response.perspective?.participations).toHaveLength(1);
    expect(response.participants.items).toHaveLength(PARTICIPANT_PAGE_SIZE);
    expect(response.participants.total).toBe(BIG_PARTICIPANTS);
    expect(response.participants.nextCursor).not.toBeNull();
    expect(response.participants.items.every((item) => item.headline?.startsWith('Fighter'))).toBe(
      true,
    );
    // One narrative request, for the one participation of the perspective entity.
    expect(scenario.narrativeRequests).toHaveLength(1);
    expect(scenario.narrativeRequests[0]).toHaveLength(1);
  });

  it('pages by editorial order, then entity id, without repeats or gaps', async () => {
    scenario.participantLimits.length = 0;
    const first = await event(BIG, ALI);
    const seen = [...first.participants.items];
    let cursor = first.participants.nextCursor;
    let pages = 1;
    while (cursor !== null) {
      const page = participantsResponseSchema.parse(
        await getParticipants(scenario.deps, scenario.release, BIG, cursor),
      );
      expect(page.participants.items.length).toBeLessThanOrEqual(PARTICIPANT_PAGE_SIZE);
      expect(page.participants.total).toBe(BIG_PARTICIPANTS);
      seen.push(...page.participants.items);
      cursor = page.participants.nextCursor;
      pages += 1;
    }
    expect(pages).toBe(BIG_PARTICIPANTS / PARTICIPANT_PAGE_SIZE);
    expect(seen).toHaveLength(BIG_PARTICIPANTS);
    expect(new Set(seen.map((item) => item.entityId)).size).toBe(BIG_PARTICIPANTS);
    expect(seen.map((item) => item.headline)).toEqual(
      Array.from({ length: BIG_PARTICIPANTS }, (_, index) => `Fighter ${String(index)}`),
    );
    // Each page asks for one more than it shows, to know whether another follows.
    expect(new Set(scenario.participantLimits)).toEqual(new Set([PARTICIPANT_PAGE_SIZE + 1]));
  });

  it('starts at the first page without a cursor, listing every participant including the one who led', async () => {
    const page = await getParticipants(scenario.deps, scenario.release, BIG, undefined);
    expect(page.participants.total).toBe(BIG_PARTICIPANTS + 1);
    expect(page.participants.items).toHaveLength(PARTICIPANT_PAGE_SIZE);
  });
});

describe('a participants cursor', () => {
  async function aCursor(): Promise<string> {
    const { participants } = await event(BIG);
    if (participants.nextCursor === null) {
      throw new Error('expected a next page');
    }
    return participants.nextCursor;
  }
  const page = (id: string, cursor: string) =>
    getParticipants(scenario.deps, scenario.release, id, cursor);

  it('is refused when its body or signature is edited, or when it is not a cursor', async () => {
    const cursor = await aCursor();
    const [body = '', signature = ''] = cursor.split('.');
    const edited = Buffer.from(
      JSON.stringify({ v: 1, release: 1, scope: `participants:${BIG}`, position: {} }),
    ).toString('base64url');
    for (const bad of [`${edited}.${signature}`, `${body}.AAAA`, body, 'junk', '']) {
      await expect(page(BIG, bad)).rejects.toMatchObject({ code: 'bad_request' });
    }
  });

  it('is refused on another event and on another release', async () => {
    const cursor = await aCursor();
    await expect(page(BADR, cursor)).rejects.toMatchObject({ code: 'bad_request' });
    const other = { ...scenario.release, number: 2 };
    await expect(getParticipants(scenario.deps, other, BIG, cursor)).rejects.toMatchObject({
      code: 'bad_request',
    });
  });

  it('is refused when it is signed with another key, or carries a position of another shape', async () => {
    const foreign = encodeCursor(Buffer.from('another key'), {
      release: 1,
      scope: `participants:${BIG}`,
      position: { editorialOrder: 1, entityId: ALI, participationId: ALI, exclude: null },
    });
    await expect(page(BIG, foreign)).rejects.toMatchObject({ code: 'bad_request' });
    const shapeless = encodeCursor(scenario.deps.cursorKey, {
      release: 1,
      scope: `participants:${BIG}`,
      position: 'start',
    });
    await expect(page(BIG, shapeless)).rejects.toMatchObject({ code: 'bad_request' });
  });
});
