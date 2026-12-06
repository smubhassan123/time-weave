import { beforeAll, describe, expect, it } from 'vitest';

import {
  PARTICIPANT_PAGE_SIZE,
  eventResponseSchema,
  participantsResponseSchema,
} from '@/shared/model';

import { encodeCursor } from './cursor';
import { getDefaultPerspective, getEvent, getParticipants, participantsScope } from './events';
import {
  ABU_BAKR,
  ALI,
  BADR,
  BIG,
  BIG_PARTICIPANTS,
  CAROL,
  HIJRA,
  PERIOD,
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

  it('carries its page look and the files attached to the pinned revision, without their names', async () => {
    const PHOTO = '00000000-0000-4000-8000-0000000000f1';
    const { content } = scenario.deps.repos;
    const deps = {
      ...scenario.deps,
      repos: {
        ...scenario.deps.repos,
        content: {
          ...content,
          eventAttachments: () =>
            Promise.resolve([
              {
                asset_id: PHOTO,
                media_type: 'image/png',
                caption: 'The wells',
                classification: 'place',
              },
            ]),
        },
      },
    };
    const { event: shared } = await getEvent(deps, scenario.release, BADR, undefined);
    expect(shared.look).toBe('default');
    expect(shared.attachments).toEqual([
      { assetId: PHOTO, mediaType: 'image/png', caption: 'The wells' },
    ]);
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
        await getParticipants(scenario.deps, scenario.release, BIG, { cursor, exclude: ALI }),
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
    const page = await getParticipants(scenario.deps, scenario.release, BIG, {});
    expect(page.participants.total).toBe(BIG_PARTICIPANTS + 1);
    expect(page.participants.items).toHaveLength(PARTICIPANT_PAGE_SIZE);
  });
});

describe('a participants cursor', () => {
  async function aCursor(): Promise<string> {
    const { participants } = await event(BIG, ALI);
    if (participants.nextCursor === null) {
      throw new Error('expected a next page');
    }
    return participants.nextCursor;
  }
  const page = (id: string, cursor: string) =>
    getParticipants(scenario.deps, scenario.release, id, { cursor, exclude: ALI });
  /** The scope the cursors of the big event's list, without ʿAlī, are made for. */
  const scope = participantsScope({
    eventId: BIG,
    role: undefined,
    query: undefined,
    exclude: ALI,
  });

  it('is refused when its body or signature is edited, or when it is not a cursor', async () => {
    const cursor = await aCursor();
    const [body = '', signature = ''] = cursor.split('.');
    const edited = Buffer.from(JSON.stringify({ v: 1, release: 1, scope, position: {} })).toString(
      'base64url',
    );
    for (const bad of [`${edited}.${signature}`, `${body}.AAAA`, body, 'junk', '']) {
      await expect(page(BIG, bad)).rejects.toMatchObject({ code: 'bad_request' });
    }
  });

  it('is refused on another event and on another release', async () => {
    const cursor = await aCursor();
    await expect(page(BADR, cursor)).rejects.toMatchObject({ code: 'bad_request' });
    const other = { ...scenario.release, number: 2 };
    await expect(
      getParticipants(scenario.deps, other, BIG, { cursor, exclude: ALI }),
    ).rejects.toMatchObject({
      code: 'bad_request',
    });
  });

  it('is refused when it is signed with another key, or carries a position of another shape', async () => {
    const foreign = encodeCursor(Buffer.from('another key'), {
      release: 1,
      scope,
      position: { editorialOrder: 1, entityId: ALI, participationId: ALI },
    });
    await expect(page(BIG, foreign)).rejects.toMatchObject({ code: 'bad_request' });
    const shapeless = encodeCursor(scenario.deps.cursorKey, {
      release: 1,
      scope,
      position: 'start',
    });
    await expect(page(BIG, shapeless)).rejects.toMatchObject({ code: 'bad_request' });
  });
});

describe('a participants list with filters', () => {
  const list = (query: Parameters<typeof getParticipants>[3]) =>
    getParticipants(scenario.deps, scenario.release, BIG, query);

  /** Every page of a list, following its cursors with the same filters. */
  async function everyPage(query: { role?: string; q?: string; exclude?: string }) {
    const pages = [participantsResponseSchema.parse(await list(query))];
    for (let last = pages[0]; last?.participants.nextCursor; last = pages[pages.length - 1]) {
      pages.push(
        participantsResponseSchema.parse(
          await list({ ...query, cursor: last.participants.nextCursor }),
        ),
      );
    }
    return pages;
  }

  it('keeps one role, with the total of that role, a page at a time', async () => {
    const pages = await everyPage({ role: 'combatant', exclude: ALI });
    expect(pages.map((page) => page.participants.total)).toEqual(pages.map(() => BIG_PARTICIPANTS));
    expect(pages.flatMap((page) => page.participants.items)).toHaveLength(BIG_PARTICIPANTS);
    const none = await list({ role: 'witness', exclude: ALI });
    expect(none.participants).toMatchObject({ items: [], total: 0, nextCursor: null });
  });

  it('searches the names of the participants, whatever the case or marks of the text', async () => {
    const found = await list({ q: '  FIGHTER 12 ', exclude: ALI });
    // "Fighter 12" and Fighter 120 to 129.
    expect(found.participants.total).toBe(11);
    expect(found.participants.items.map((item) => item.headline)).toContain('Fighter 129');
    expect(
      found.participants.entities.every((entity) => entity.name.startsWith('Fighter 12')),
    ).toBe(true);
  });

  it('searches the part played as well as the name', async () => {
    const found = await getParticipants(scenario.deps, scenario.release, BADR, { q: 'wit' });
    expect(found.participants.items.map((item) => [item.entityId, item.role])).toEqual([
      [ALI, 'witness'],
    ]);
    expect(found.participants.total).toBe(1);
  });

  it('combines a role and a search, and leaves the participants it names in the page', async () => {
    const found = await list({ role: 'combatant', q: 'fighter 29', exclude: ALI });
    expect(found.participants.total).toBe(11);
    expect(found.participants.entities).toHaveLength(11);
    expect(found.participants.entities.map((entity) => entity.type)).toContain('person');
  });

  it('is a page of the whole list when the search text has nothing to match on', async () => {
    const found = await list({ q: ' ʿ ', exclude: ALI });
    expect(found.participants.total).toBe(BIG_PARTICIPANTS);
  });

  it('refuses a cursor replayed with another role, search, or entity left out', async () => {
    const first = await list({ role: 'combatant', q: 'fighter', exclude: ALI });
    const cursor = first.participants.nextCursor ?? '';
    expect(cursor).not.toBe('');
    const same = { cursor, role: 'combatant', q: 'fighter', exclude: ALI };
    await expect(list(same)).resolves.toBeDefined();
    for (const changed of [
      { ...same, role: 'witness' },
      { ...same, q: 'fighter 1' },
      { ...same, exclude: ABU_BAKR },
      { cursor },
      { cursor, role: 'combatant', q: 'fighter' },
    ]) {
      await expect(list(changed)).rejects.toMatchObject({ code: 'bad_request' });
    }
  });

  it('normalizes the search text before binding it, so the same search is the same list', async () => {
    const first = await list({ q: 'FIGHTER', exclude: ALI });
    const cursor = first.participants.nextCursor ?? '';
    await expect(list({ cursor, q: 'fighter', exclude: ALI })).resolves.toBeDefined();
  });
});

describe('who is in an event, by role', () => {
  const composition = async (eventId: string, perspective?: string) =>
    (await getEvent(scenario.deps, scenario.release, eventId, perspective)).composition;

  it('counts the participations of each role, in the author’s order, and people apart from groups', async () => {
    expect(await composition(BADR)).toEqual({
      people: 3,
      groups: 0,
      roles: [
        { role: 'companion', roleLabel: 'Companion', count: 1 },
        { role: 'witness', roleLabel: 'Witness', count: 1 },
        { role: 'combatant', roleLabel: 'Combatant', count: 1 },
      ],
    });
    expect(await composition(BIG)).toEqual({
      people: 300,
      groups: 1,
      roles: [{ role: 'combatant', roleLabel: 'Combatant', count: 301 }],
    });
  });

  it('leaves out the perspective entity’s own parts, which are shown apart', async () => {
    expect(await composition(BADR, ALI)).toEqual({
      people: 1,
      groups: 0,
      roles: [{ role: 'companion', roleLabel: 'Companion', count: 1 }],
    });
    expect((await composition(BIG, ALI)).people).toBe(299);
  });

  it('adds up to the total of the unfiltered list', async () => {
    const response = await getEvent(scenario.deps, scenario.release, BIG, ALI);
    const counted = response.composition.roles.reduce((sum, role) => sum + role.count, 0);
    expect(counted).toBe(response.participants.total);
    expect(response.composition.people + response.composition.groups).toBe(counted);
  });

  it('is empty for an event nobody took part in', async () => {
    expect(await composition(PERIOD)).toEqual({ people: 0, groups: 0, roles: [] });
  });
});

describe('the perspective an event opens read as', () => {
  /** The participants query of the release, answering as if these were the central figures. */
  const withCentral = (central: readonly string[]) => {
    const { content } = scenario.deps.repos;
    const asked: unknown[] = [];
    return {
      asked,
      deps: {
        ...scenario.deps,
        repos: {
          ...scenario.deps.repos,
          content: {
            ...content,
            participants: (...args: Parameters<typeof content.participants>) => {
              asked.push(args[2].filters);
              return Promise.resolve({
                items: central.map((entityId, order) => ({
                  participation_id: entityId,
                  revision: 1,
                  entity_id: entityId,
                  event_id: BADR,
                  role_key: 'central-figure',
                  role_label: null,
                  headline: null,
                  editorial_order: order,
                })),
                total: central.length,
              });
            },
          },
        },
      },
    };
  };

  it('is the one central figure of the event, asking the release only for that role', async () => {
    const { deps, asked } = withCentral([ALI]);
    expect(await getDefaultPerspective(deps, scenario.release, BADR)).toBe(ALI);
    expect(asked).toEqual([{ role: 'central-figure' }]);
  });

  it('is no one when the event has two central figures, or none', async () => {
    expect(
      await getDefaultPerspective(withCentral([ALI, ABU_BAKR]).deps, scenario.release, BADR),
    ).toBeNull();
    expect(await getDefaultPerspective(withCentral([]).deps, scenario.release, BADR)).toBeNull();
  });

  it('is no one for an event whose parts are all of other roles', async () => {
    expect(await getDefaultPerspective(scenario.deps, scenario.release, BADR)).toBeNull();
  });
});
