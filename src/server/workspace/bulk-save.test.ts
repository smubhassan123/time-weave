import { describe, expect, it } from 'vitest';

import type { Operation } from '@/shared/model';

import type { WorkspaceDeps } from './deps';
import { saveEdit } from './save';
import {
  beforeRule,
  createEntityOp,
  createEventOp,
  createPassageOp,
  entityVersion,
  eventVersion,
  id,
  mentionNode,
  participationOp,
  passageVersion,
  saveRuleOp,
  storyOf,
  textNode,
} from './testing/builders';
import { createMemoryWorkspace } from './testing/memory-workspace';
import { undoEdit } from './undo';

/** What the workspace holds before the big edit: 40 people, 40 events, 20 passages, a source. */
const HELD = 40;
const PASSAGES = 20;
/** What the big edit creates. */
const CREATED = 60;

const person = (n: number) => id(1000 + n);
const lifespan = (n: number) => id(2000 + n);
const event = (n: number) => id(3000 + n);
const passage = (n: number) => id(4000 + n);
const participation = (n: number) => id(6000 + n);
const rule = (n: number) => id(7000 + n);
const SOURCE = id(5000);
const range = (count: number) => Array.from({ length: count }, (_, n) => n);

const quran = (n: number) =>
  passageVersion({ reference: { kind: 'quran', surah: 33, firstAyah: n + 1, lastAyah: n + 1 } });

/** The workspace as an earlier edit left it. */
async function held() {
  const ws = createMemoryWorkspace();
  await saveEdit(ws.deps, {
    summary: 'Seed',
    operations: [
      {
        op: 'save_source',
        sourceId: SOURCE,
        version: {
          kind: 'book',
          title: 'A book',
          author: null,
          locator: null,
          assetId: null,
          url: null,
          note: null,
        },
      },
      ...range(HELD).flatMap((n): Operation[] => [
        createEntityOp(person(n), lifespan(n), `held-${String(n)}`, `Held ${String(n)}`),
        createEventOp(event(n), `held-event-${String(n)}`, `Held event ${String(n)}`),
        participationOp(participation(n), person(n), event(n)),
      ]),
      ...range(PASSAGES).map((n) => ({
        ...createPassageOp(passage(n), [], {}, `held-passage-${String(n)}`),
        version: quran(n),
      })),
    ],
  });
  return ws;
}

/**
 * The repositories of the workspace, each call counted by name, so a test can say how often an
 * edit reads and what it reads one record at a time.
 */
function counting(deps: WorkspaceDeps) {
  const calls: string[] = [];
  const count = <R extends Record<string, (...args: never[]) => unknown>>(
    name: string,
    repo: R,
  ): R =>
    Object.fromEntries(
      Object.entries(repo).map(([method, read]) => [
        method,
        (...args: never[]) => {
          calls.push(`${name}.${method}`);
          return read(...args);
        },
      ]),
    ) as R;
  const { repos } = deps;
  return {
    calls,
    deps: {
      ...deps,
      repos: {
        assets: count('assets', repos.assets),
        entities: count('entities', repos.entities),
        events: count('events', repos.events),
        participations: count('participations', repos.participations),
        timingRules: count('timingRules', repos.timingRules),
        sources: count('sources', repos.sources),
        places: count('places', repos.places),
        passages: count('passages', repos.passages),
        readingPaths: count('readingPaths', repos.readingPaths),
        featuredComparisons: count('featuredComparisons', repos.featuredComparisons),
        roles: count('roles', repos.roles),
        siteState: repos.siteState,
        releases: repos.releases,
        workspaceEdits: repos.workspaceEdits,
      },
    },
  };
}

/** A save of every kind of operation an import makes, for records that are new and records that exist. */
function bigEdit(): Operation[] {
  const newPerson = (n: number) => person(HELD + n);
  const newEvent = (n: number) => event(HELD + n);
  const about = storyOf(textNode('Friend of '), mentionNode(person(0)));
  return [
    ...range(CREATED).map((n) => {
      const created = createEntityOp(
        newPerson(n),
        lifespan(HELD + n),
        `new-${String(n)}`,
        `New ${String(n)}`,
      );
      return {
        ...created,
        version: { ...created.version, about },
        citations: [{ sourceId: SOURCE }],
      };
    }),
    ...range(CREATED).map((n) =>
      createEventOp(newEvent(n), `new-event-${String(n)}`, `New event ${String(n)}`),
    ),
    // A revision of what exists: of people, of events (their attachments copy forward), of passages (their links too).
    ...range(HELD).map((n): Operation => ({
      op: 'save_entity',
      version: { ...entityVersion(person(n), `Held ${String(n)}`), about },
      citations: [],
    })),
    ...range(HELD).map((n): Operation => ({
      op: 'save_event',
      version: eventVersion(event(n), `Held event ${String(n)}, revised`),
      citations: [{ sourceId: SOURCE }],
    })),
    ...range(PASSAGES).map((n): Operation => ({
      op: 'save_passage',
      passageId: passage(n),
      version: { ...quran(n), translation: 'Revised' },
    })),
    ...range(PASSAGES).map((n): Operation => ({
      ...createPassageOp(
        passage(PASSAGES + n),
        [{ eventId: event(n), relation: 'about' }],
        {},
        `new-passage-${String(n)}`,
      ),
      version: quran(PASSAGES + n),
    })),
    // New participations of new people in held and new events, and the held ones revised.
    ...range(CREATED).map((n) =>
      participationOp(
        participation(HELD + n),
        newPerson(n),
        n % 2 === 0 ? newEvent(n) : event(n % HELD),
      ),
    ),
    ...range(HELD).map((n) => participationOp(participation(n), person(n), event(n))),
    ...range(PASSAGES).map((n) => saveRuleOp(rule(n), beforeRule(event(n), event(n + 1)))),
  ];
}

describe('an edit of hundreds of operations', () => {
  it('reads the records it names in bulk, never one request for each', async () => {
    const ws = await held();
    const { calls, deps } = counting(ws.deps);
    const operations = bigEdit();
    expect(operations.length).toBeGreaterThan(300);

    const saved = await saveEdit(deps, { summary: 'A big edit', operations });

    // Two plans: the seed and this edit. Each operation made its change.
    expect(ws.applied).toHaveLength(2);
    expect(saved.changedRecords).toHaveLength(
      CREATED * 2 + CREATED + HELD * 3 + PASSAGES * 2 + CREATED + PASSAGES,
    );
    // One read per bulk question, a few rounds of them, and none by a single record.
    const single = calls.filter((call) =>
      /\.(get|getCurrent|getBySlug|getVersion|listByEntity|listAssets|listLinks)$/.test(call),
    );
    expect(single).toEqual([]);
    expect(calls.length).toBeLessThanOrEqual(30);
  });

  it('keeps what an earlier operation of the edit says over what the database holds', async () => {
    const ws = await held();
    const { calls, deps } = counting(ws.deps);
    // The second participation claims what the first one just did, and the rule points at an event created before it.
    const first = participationOp(id(9001), person(0), event(1), 'leader');
    const second = participationOp(id(9002), person(0), event(1), 'leader');
    await expect(
      saveEdit(deps, { summary: 'Clash', operations: [first, second] }),
    ).rejects.toMatchObject({ kind: 'conflict' });
    const created = createEventOp(id(9003), 'made-in-the-edit');
    const saved = await saveEdit(deps, {
      summary: 'Made then pointed at',
      operations: [created, saveRuleOp(id(9004), beforeRule(id(9003), event(0)))],
    });
    expect(saved.changedRecords).toHaveLength(2);
    expect(calls.filter((call) => call.endsWith('.get'))).toEqual([]);
  });

  it('reads the records of an edit it undoes in bulk, not one by one', async () => {
    const ws = await held();
    const saved = await saveEdit(ws.deps, {
      summary: 'Many events',
      operations: range(CREATED).map((n) =>
        createEventOp(event(HELD + n), `new-event-${String(n)}`, `New event ${String(n)}`),
      ),
    });
    const { calls, deps } = counting(ws.deps);

    const undone = await undoEdit(deps, { editId: saved.editId });

    expect(undone.changedRecords).toHaveLength(CREATED);
    expect(calls.filter((call) => /\.(get|getCurrent)$/.test(call))).toEqual([]);
  });
});
