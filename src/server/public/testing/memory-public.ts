import 'server-only';

import { z } from 'zod';

import { deriveSigningKey } from '@/server/helpers/cursor';
import { buildRelease } from '@/server/release/build';
import { createMemoryRelease } from '@/server/release/testing/memory-release';
import type { MemoryRelease } from '@/server/release/testing/memory-release';
import { instant, occurrenceDateAt } from '@/server/release/testing/rules';
import type {
  EntityParticipation,
  Narrative,
  ParticipantFilters,
  ParticipantPosition,
  PublicContentRepo,
  ReleasedParticipation,
  ReleasedPath,
} from '@/server/repo/public-content';
import type { LinkedType, PublicLinksRepo } from '@/server/repo/public-links';
import type { PublicRepos } from '@/server/repo/public-reads';
import { getPublishedRelease } from '@/server/repo/public-release';
import type { PublishedRelease } from '@/server/repo/public-release';
import type { PublicTimingRepo } from '@/server/repo/public-timing';
import { createMockClient, respond } from '@/server/repo/testing/mock-client';
import {
  accountOf,
  beforeRule,
  entityVersion,
  eventVersion,
  id,
  mentionNode,
  passageVersion,
  storyOf,
  textNode,
} from '@/server/workspace/testing/builders';
import type { SearchGroup } from '@/shared/editor';
import { normalizeSearchText } from '@/shared/helpers';
import { boundKindSchema, endpointSchema, extentsOverlap } from '@/shared/model';
import type {
  Endpoint,
  EntityVersion,
  EventVersion,
  ParticipationVersion,
  PassageVersion,
  TimingRule,
} from '@/shared/model';

import type { PublicDeps } from '../deps';
import { isUnplaced } from '../extent';

/**
 * A small release built by the real release builder, and in-memory stand-ins for the public
 * repositories over it. The timing side is what the builder wrote (resolved windows,
 * explanations, graph artifacts), so the services read real stored graphs. The content side is
 * a plain description of the same records. Neither runs SQL: the repositories' own tests check
 * the queries.
 */

export const ALI = id(1);
export const ALI_LIFE = id(2);
export const ABU_BAKR = id(3);
export const ABU_BAKR_LIFE = id(4);
export const CAROL = id(5);
export const CAROL_LIFE = id(6);
/** A person who is still living: the end of the life is not a point of the graph. */
export const DAVE = id(7);
export const DAVE_LIFE = id(8);
export const HIJRA = id(10);
export const BADR = id(11);
export const PERIOD = id(12);
export const PHASE = id(13);
export const UNKNOWN_A = id(14);
export const UNKNOWN_B = id(15);
export const UNKNOWN_C = id(16);
export const UNKNOWN_D = id(17);
/** The opening single combats: its own event, placed inside Badr by a containment rule. */
export const DUELS = id(18);
export const BIG = id(20);
export const SOURCE = id(30);
/** Al-Anfal 8:9, revealed during Badr. */
export const PASSAGE_BADR = id(70);
/** Al-Anfal 8:1-4: tied to Badr, to the Hijra, and to an event nothing dates. */
export const PASSAGE_ANFAL = id(71);
/** Al-Jumu'ah 62:9, placed in the Medinan phase and tied to no event. */
export const PASSAGE_JUMUAH = id(72);
/** Bukhari 1, said during the Hijra. */
export const PASSAGE_INTENTIONS = id(73);
/** Al-Anfal 8:70, a draft: not in the release. */
export const PASSAGE_DRAFT = id(74);
/** Muslim 5, a draft: not in the release, so Muslim is not among its collections. */
export const PASSAGE_DRAFT_HADITH = id(75);
/** The slug of the period event that defines the Medinan phase. */
export const MEDINAN_PHASE = 'medinan-phase';
export const LIFE_OF_ALI_PATH = id(50);

/** A step of a path with no perspective of its own and no note. */
export const NO_NOTE = {
  perspective_entity_id: null,
  narrative: null,
  narrative_schema_version: null,
  narrative_refs: null,
} as const;
export const FEATURED = id(60);
export const RELEASE_NUMBER = 1;

/** The participations of the big event: one per synthetic entity, 300 in all. */
export const BIG_PARTICIPANTS = 300;
export const bigParticipant = (index: number) => id(1000 + index);
export const bigParticipation = (index: number) => id(2000 + index);

/** Authored containment rules: the first event is inside the second. */
const CONTAINMENTS = [{ inner: DUELS, outer: BADR }] as const;

/** Dated by nothing; A is before B and C, and B before D (so A before D follows). */
const UNKNOWN_EVENTS = [UNKNOWN_A, UNKNOWN_B, UNKNOWN_C, UNKNOWN_D];

const endpointRule = (
  a: { eventId: string; endpoint: Endpoint },
  b: { eventId: string; endpoint: Endpoint },
  strict: boolean,
): TimingRule => ({
  kind: 'endpoint_order',
  eventA: a,
  eventB: b,
  definition: { strict },
  definitionSchemaVersion: 1,
  originalText: null,
  normalizationState: 'not_required',
  normalizationPolicyVersion: null,
  sourceCalendar: null,
  sourcePrecision: null,
  yearCountForm: null,
});

/** `inner` lies inside `outer`: the author's "contained in" rule. */
export const containmentRule = (inner: string, outer: string): TimingRule => ({
  kind: 'containment',
  eventA: { eventId: inner },
  eventB: { eventId: outer },
  definition: {},
  definitionSchemaVersion: 1,
  originalText: null,
  normalizationState: 'not_required',
  normalizationPolicyVersion: null,
  sourceCalendar: null,
  sourcePrecision: null,
  yearCountForm: null,
});

/** What the Hijra says of itself: in the world the builder reads, and in the content repository below. */
const HIJRA_SUMMARY = 'The migration to Medina.';
const HIJRA_BODY = storyOf(textNode('After '), mentionNode(ALI), textNode(' left.'));
const ALI_ABOUT = storyOf(textNode('A cousin of the Prophet.'));

type Row = Record<string, unknown>;

interface Participation {
  readonly id: string;
  readonly entityId: string;
  readonly eventId: string;
  readonly roleKey: string;
  readonly roleLabel: string | null;
  readonly headline: string | null;
  readonly editorialOrder: number;
  readonly narrative: ReturnType<typeof accountOf> | null;
}

export interface Scenario {
  readonly deps: PublicDeps;
  readonly release: PublishedRelease;
  readonly world: MemoryRelease;
  /** The participation ids each `narratives` call asked for. */
  readonly narrativeRequests: string[][];
  /** The largest page each `participants` call asked for. */
  readonly participantLimits: number[];
}

const ALI_NARRATIVE = accountOf(textNode('Ali held the line at Badr.'));

/** Stands for what the author saved: people, events, parts, and the rules between them. */
function seed(world: MemoryRelease): Participation[] {
  world.entity(ALI, ALI_LIFE, { version: { ...entityVersion(ALI, 'Ali'), about: ALI_ABOUT } });
  world.entity(ABU_BAKR, ABU_BAKR_LIFE, {
    version: { ...entityVersion(ABU_BAKR, 'Abu Bakr'), aliases: ['al-Ṣiddīq'] },
  });
  world.entity(CAROL, CAROL_LIFE, { version: entityVersion(CAROL, 'Carol') });
  world.entity(DAVE, DAVE_LIFE, { version: { ...entityVersion(DAVE, 'Dave'), isOngoing: true } });
  world.event(HIJRA, {
    ...eventVersion(HIJRA, 'The Hijra'),
    summary: HIJRA_SUMMARY,
    body: HIJRA_BODY,
  });
  world.event(BADR, eventVersion(BADR, 'The Battle of Badr'));
  world.event(PERIOD, eventVersion(PERIOD, 'The Medinan period', 'period'), {
    slug: MEDINAN_PHASE,
  });
  world.event(PHASE, eventVersion(PHASE, 'Ali in Medina', 'phase'));
  for (const unknown of UNKNOWN_EVENTS) {
    world.event(unknown, eventVersion(unknown, `Undated ${unknown.slice(-2)}`));
  }
  world.event(BIG, eventVersion(BIG, 'A battle of many'));
  world.event(DUELS, eventVersion(DUELS, 'The opening single combats'));

  const passage = (reference: PassageVersion['reference'], translation: string, extra = {}) =>
    passageVersion({ reference, translation, ...extra });
  world.source(SOURCE, 'Sira');
  // The events the content repository below says cite it.
  world.link(SOURCE, 'event', HIJRA);
  world.link(SOURCE, 'event', BADR);
  world.passage(
    PASSAGE_BADR,
    passage({ kind: 'quran', surah: 8, firstAyah: 9, lastAyah: 9 }, 'When you sought help', {
      note: accountOf(textNode('Revealed as the army met.')),
      sourceId: SOURCE,
    }),
    [{ eventId: BADR, relation: 'revealed_during' }],
  );
  world.passage(
    PASSAGE_ANFAL,
    passage(
      { kind: 'quran', surah: 8, firstAyah: 1, lastAyah: 4 },
      'They ask you about the spoils',
    ),
    [
      { eventId: UNKNOWN_A, relation: 'revealed_during' },
      { eventId: BADR, relation: 'about', note: 'The spoils of the battle' },
      { eventId: HIJRA, relation: 'about' },
    ],
  );
  world.passage(
    PASSAGE_JUMUAH,
    passage({ kind: 'quran', surah: 62, firstAyah: 9, lastAyah: 9 }, 'When the call is made', {
      eraKey: 'medinan-phase',
    }),
  );
  world.passage(
    PASSAGE_INTENTIONS,
    passage(
      { kind: 'hadith', collectionKey: 'bukhari', number: 1 },
      'Actions are by intentions, and each person has what they intended. '.repeat(5),
      { transliteration: null },
    ),
    [{ eventId: HIJRA, relation: 'said_during' }],
  );
  world.passage(
    PASSAGE_DRAFT,
    passage({ kind: 'quran', surah: 8, firstAyah: 70, lastAyah: 70 }, 'A draft'),
    [{ eventId: BADR, relation: 'revealed_during' }],
    { readiness: 'draft' },
  );
  world.passage(
    PASSAGE_DRAFT_HADITH,
    passage({ kind: 'hadith', collectionKey: 'muslim', number: 5 }, 'A draft hadith'),
    [{ eventId: HIJRA, relation: 'said_during' }],
    { readiness: 'draft' },
  );

  world.path(
    LIFE_OF_ALI_PATH,
    [
      { eventId: BADR, itemId: id(51) },
      { eventId: HIJRA, itemId: id(52) },
    ],
    {
      title: 'The life of Ali',
      summary: 'Ali, from Badr to the Hijra.',
      perspectiveEntityId: ALI,
    },
  );
  world.comparison(FEATURED, [ABU_BAKR, ALI], { title: 'The first two caliphs' });

  const rules: [string, TimingRule][] = [
    [id(40), occurrenceDateAt(HIJRA, instant('100'))],
    [id(41), beforeRule(HIJRA, BADR)],
    [id(42), beforeRule(HIJRA, PERIOD)],
    [
      id(43),
      endpointRule(
        { eventId: PHASE, endpoint: 'start' },
        { eventId: BADR, endpoint: 'start' },
        false,
      ),
    ],
    [
      id(44),
      endpointRule({ eventId: BADR, endpoint: 'end' }, { eventId: PHASE, endpoint: 'end' }, false),
    ],
    [id(45), occurrenceDateAt(BIG, instant('500'))],
    [id(46), beforeRule(UNKNOWN_A, UNKNOWN_B)],
    [id(47), beforeRule(UNKNOWN_A, UNKNOWN_C)],
    [id(48), beforeRule(UNKNOWN_B, UNKNOWN_D)],
    ...CONTAINMENTS.map(({ inner, outer }, index): [string, TimingRule] => [
      id(49 + index),
      containmentRule(inner, outer),
    ]),
  ];
  rules.forEach(([ruleId, rule]) => {
    world.rule(ruleId, rule);
  });

  const part = (
    n: number,
    entityId: string,
    eventId: string,
    roleKey: string,
    extra: Partial<Participation> = {},
  ): Participation => ({
    id: id(100 + n),
    entityId,
    eventId,
    roleKey,
    roleLabel: null,
    headline: null,
    editorialOrder: 0,
    narrative: null,
    ...extra,
  });
  const participations = [
    part(1, ALI, HIJRA, 'stayed-behind', {
      roleLabel: 'Stayed behind in Mecca',
      headline: 'Slept in the Prophet’s bed',
      narrative: accountOf(textNode('Ali stayed.')),
    }),
    part(2, ABU_BAKR, HIJRA, 'companion', { headline: 'Accompanied the Prophet' }),
    part(3, ALI, BADR, 'combatant', {
      headline: 'Held the line',
      editorialOrder: 2,
      narrative: ALI_NARRATIVE,
    }),
    part(4, ALI, BADR, 'witness', { headline: 'Saw it', editorialOrder: 1 }),
    part(5, ABU_BAKR, BADR, 'companion', { headline: 'Stood beside him', editorialOrder: 1 }),
    part(6, ALI, PHASE, 'subject'),
    part(7, CAROL, UNKNOWN_A, 'participant'),
    part(8, CAROL, UNKNOWN_B, 'participant'),
    part(9, CAROL, UNKNOWN_C, 'participant'),
    part(11, CAROL, UNKNOWN_D, 'participant'),
    part(10, ALI, BIG, 'combatant', { headline: 'Fought', editorialOrder: 150 }),
    part(12, ABU_BAKR, DUELS, 'combatant', { headline: 'Fought in the opening duels' }),
    ...Array.from({ length: BIG_PARTICIPANTS }, (_, index) =>
      part(0, bigParticipant(index), BIG, 'combatant', {
        id: bigParticipation(index),
        headline: `Fighter ${String(index)}`,
        editorialOrder: index,
        narrative: accountOf(textNode(`Long account of fighter ${String(index)}`)),
      }),
    ),
  ];
  // Only the real people take part in the engine's world; the 300 only fill a participant list.
  const fillers = new Set(
    Array.from({ length: BIG_PARTICIPANTS }, (_, index) => bigParticipation(index)),
  );
  for (const participation of participations.filter((candidate) => !fillers.has(candidate.id))) {
    world.participation(participation.id, {
      entityId: participation.entityId,
      eventId: participation.eventId,
      roleKey: participation.roleKey,
      roleLabel: participation.roleLabel,
      headline: participation.headline,
      narrative: participation.narrative,
      editorialOrder: participation.editorialOrder,
      impliedRulesEnabled: true,
    });
  }
  return participations;
}

/** The records of a release in plain form, as the in-memory content repository answers them. */
interface ContentWorld {
  readonly people: readonly {
    id: string;
    life: string;
    slug: string;
    name: string;
    ongoing: boolean;
    /** What the author saved, when a scenario states more than the name. */
    version?: EntityVersion;
  }[];
  /** Every event, lifespans included. */
  readonly events: readonly Row[];
  readonly participations: readonly Participation[];
  /** Authored containment rules: `inner` is inside `outer`. */
  readonly containments: readonly { readonly inner: string; readonly outer: string }[];
}

/** Builds and publishes release 1 of `world`, and stands the public repositories over it. */
async function publishScenario(world: MemoryRelease, content: ContentWorld): Promise<Scenario> {
  const outcome = await buildRelease(world.deps, { parentReleaseId: null, notes: null });
  if (outcome.status !== 'built') {
    throw new Error(`the scenario did not build: ${JSON.stringify(outcome).slice(0, 300)}`);
  }
  const release = await getPublishedRelease(
    createMockClient(
      respond({
        id: outcome.releaseId,
        number: RELEASE_NUMBER,
        normalizer_version: '1',
        published_at: '2026-12-02T00:00:00Z',
      }),
    ).db,
    RELEASE_NUMBER,
  );

  const narrativeRequests: string[][] = [];
  const participantLimits: number[] = [];
  const repos: PublicRepos = {
    release: (number) =>
      number === RELEASE_NUMBER
        ? Promise.resolve(release)
        : Promise.reject(new Error(`release ${String(number)} is not published`)),
    currentRelease: () => Promise.resolve(release),
    content: memoryContent(content, world, narrativeRequests, participantLimits),
    links: memoryLinks(content, world),
    timing: memoryTiming(world),
    artifacts: { getJson: (key) => Promise.resolve(world.artifacts.get(key)) },
    // No file is held: the asset route has its own test.
    assets: { released: () => Promise.resolve(null) },
    files: { download: () => Promise.resolve(null) },
  };
  return {
    deps: { repos, cursorKey: deriveSigningKey('test-secret', 'tw-cursor-v1') },
    release,
    world,
    narrativeRequests,
    participantLimits,
  };
}

const PEOPLE = [
  { id: ALI, life: ALI_LIFE, slug: 'ali', name: 'Ali', ongoing: false },
  {
    id: ABU_BAKR,
    life: ABU_BAKR_LIFE,
    slug: 'abu-bakr',
    name: 'Abu Bakr',
    ongoing: false,
    version: { ...entityVersion(ABU_BAKR, 'Abu Bakr'), aliases: ['al-Ṣiddīq'] },
  },
  { id: CAROL, life: CAROL_LIFE, slug: 'carol', name: 'Carol', ongoing: false },
  { id: DAVE, life: DAVE_LIFE, slug: 'dave', name: 'Dave', ongoing: true },
];

const eventRow = (
  id: string,
  title: string,
  kind: string,
  displayClass: string,
  slug = id,
): Row => ({
  id,
  slug,
  title,
  kind,
  display_class: displayClass,
});

export async function createScenario(): Promise<Scenario> {
  const world = createMemoryRelease();
  const participations = seed(world);
  return publishScenario(world, {
    people: PEOPLE,
    participations,
    containments: CONTAINMENTS,
    events: [
      eventRow(HIJRA, 'The Hijra', 'momentary', 'event'),
      eventRow(BADR, 'The Battle of Badr', 'momentary', 'event'),
      eventRow(PERIOD, 'The Medinan period', 'duration', 'period', MEDINAN_PHASE),
      eventRow(PHASE, 'Ali in Medina', 'duration', 'phase'),
      ...UNKNOWN_EVENTS.map((unknown) =>
        eventRow(unknown, `Undated ${unknown.slice(-2)}`, 'momentary', 'event'),
      ),
      eventRow(BIG, 'A battle of many', 'momentary', 'event'),
      eventRow(DUELS, 'The opening single combats', 'momentary', 'event'),
      ...PEOPLE.map((person) =>
        eventRow(person.life, `Life of ${person.name}`, 'duration', 'lifespan'),
      ),
    ],
  });
}

/** What the author saved, as a fixture states it (`ScenarioInput` of the fixtures module). */
export interface WorldInput {
  readonly entities: readonly {
    id: string;
    lifespanEventId: string;
    version: EntityVersion;
  }[];
  readonly events: readonly { id: string; version: EventVersion }[];
  readonly participations: readonly ParticipationVersion[];
  readonly rules: readonly { id: string; rule: TimingRule }[];
}

/**
 * A release built from a scenario of the fixtures (the tests import it, this file may not), so
 * the services read what the real builder wrote for it. The people are the entities, and every
 * event of the input is listed with the display class it was saved with.
 */
export async function createScenarioFrom(input: WorldInput): Promise<Scenario> {
  const world = createMemoryRelease();
  const lifespans = new Set(input.entities.map((entity) => entity.lifespanEventId));
  for (const entity of input.entities) {
    const lifespan = input.events.find((event) => event.id === entity.lifespanEventId);
    world.entity(entity.id, entity.lifespanEventId, {
      version: entity.version,
      ...(lifespan === undefined ? {} : { lifespan: lifespan.version }),
    });
  }
  for (const event of input.events.filter((candidate) => !lifespans.has(candidate.id))) {
    world.event(event.id, event.version);
  }
  const participations = input.participations.map((version, index): Participation => {
    const participationId = id(100 + index);
    world.participation(participationId, version);
    return { id: participationId, ...version };
  });
  for (const { id: ruleId, rule } of input.rules) {
    world.rule(ruleId, rule);
  }
  return publishScenario(world, {
    people: input.entities.map((entity) => ({
      id: entity.id,
      life: entity.lifespanEventId,
      slug: entity.id,
      name: entity.version.displayName,
      ongoing: entity.version.isOngoing,
      version: entity.version,
    })),
    participations,
    containments: input.rules.flatMap(({ rule }) =>
      rule.kind === 'containment'
        ? [{ inner: rule.eventA.eventId, outer: rule.eventB.eventId }]
        : [],
    ),
    events: input.events.map((event) =>
      eventRow(event.id, event.version.title, event.version.kind, event.version.displayClass),
    ),
  });
}

/** Every person and event of the scenario is in the release, none is archived, and slugs name people. */
function memoryLinks({ people, events }: ContentWorld, world: MemoryRelease): PublicLinksRepo {
  const has = (type: LinkedType, itemId: string) =>
    type === 'entity'
      ? people.some((person) => person.id === itemId)
      : type === 'event'
        ? events.some((event) => event.id === itemId)
        : type === 'passage'
          ? world.items.some((item) => item.item_type === 'passage' && item.item_id === itemId)
          : itemId === LIFE_OF_ALI_PATH;
  return {
    pinnedAmong: (_release, type, ids) =>
      Promise.resolve(new Set(ids.filter((itemId) => has(type, itemId)))),
    trail: (_release, type, ref) => {
      const found =
        type === 'entity'
          ? people.find((person) => ('id' in ref ? person.id === ref.id : person.slug === ref.slug))
          : type === 'event'
            ? events.find((event) => ('id' in ref ? event.id === ref.id : event.slug === ref.slug))
            : type === 'passage'
              ? world.tables.passages?.find((passage) =>
                  'id' in ref ? passage.id === ref.id : passage.slug === ref.slug,
                )
              : 'id' in ref && ref.id === LIFE_OF_ALI_PATH
                ? { id: LIFE_OF_ALI_PATH }
                : undefined;
      const id = found === undefined ? null : (found.id as string);
      return Promise.resolve(
        id === null ? null : { id, archived: false, pinned: has(type, id) ? id : null },
      );
    },
    lastTitle: () => Promise.resolve(null),
  };
}

/** The passage versions the release pins, with their slugs. */
function pinnedPassages(world: MemoryRelease): { version: Row; slug: string }[] {
  return world.items
    .filter((item) => item.item_type === 'passage')
    .flatMap((pin) => {
      const version = (world.tables.passage_versions ?? []).find(
        (row) => row.passage_id === pin.item_id && row.revision === pin.revision,
      );
      const identity = (world.tables.passages ?? []).find((row) => row.id === pin.item_id);
      return version === undefined || identity === undefined
        ? []
        : [{ version, slug: String(identity.slug) }];
    });
}

function memoryTiming(world: MemoryRelease): PublicTimingRepo {
  const resolvedAll = [...world.written].flatMap(([resultId, written]) =>
    written.events.map((event) => ({
      componentResultId: resultId,
      eventId: event.event_id,
      start: event.start_window,
      end: event.end_window,
      startKind: boundKindSchema.parse(event.start_bound_kind),
      endKind: boundKindSchema.parse(event.end_bound_kind),
      possibleExtent: event.possible_extent,
    })),
  );
  // Every explanation has one id, whichever events a read asks for.
  const explanationsAll = [...world.written]
    .flatMap(([resultId, written]) =>
      written.explanations.map((explanation) => ({ resultId, explanation })),
    )
    .map(({ resultId, explanation }, index) => ({
      id: id(700 + index),
      componentResultId: resultId,
      eventId: explanation.event_id,
      endpoint: endpointSchema.parse(explanation.endpoint),
      side: z.enum(['lower', 'upper']).parse(explanation.side),
      chain: explanation.chain,
    }));
  return {
    resolved: (_release, eventIds, placement) =>
      Promise.resolve(
        resolvedAll.filter((event) => {
          if (!eventIds.includes(event.eventId)) {
            return false;
          }
          if (placement === undefined) {
            return true;
          }
          if (placement === 'unplaced') {
            return isUnplaced(event);
          }
          const window = {
            lower: placement.from,
            lowerInclusive: true,
            upper: placement.to,
            upperInclusive: false,
          };
          return !isUnplaced(event) && extentsOverlap(event.possibleExtent, window);
        }),
      ),
    explanations: (_release, events) =>
      Promise.resolve(
        explanationsAll.filter((explanation) =>
          events.some(
            (event) =>
              event.eventId === explanation.eventId &&
              event.componentResultId === explanation.componentResultId,
          ),
        ),
      ),
    graphKeys: (_release, resultIds) =>
      Promise.resolve(
        new Map(
          world.results
            .filter((result) => resultIds.includes(result.id))
            .map((result) => [result.id, result.graph_artifact_key]),
        ),
      ),
  };
}

function memoryContent(
  { people, events, participations, containments }: ContentWorld,
  world: MemoryRelease,
  narrativeRequests: string[][],
  participantLimits: number[],
): PublicContentRepo {
  const doc = (field: { doc: unknown; schemaVersion: number } | null, refs: Row) => ({
    body: (field?.doc ?? null) as never,
    body_schema_version: field?.schemaVersion ?? null,
    body_refs: (field === null ? null : refs) as never,
  });
  const about = (field: { doc: unknown; schemaVersion: number } | null, refs: Row) => ({
    about: (field?.doc ?? null) as never,
    about_schema_version: field?.schemaVersion ?? null,
    about_refs: (field === null ? null : refs) as never,
  });
  const entityParticipation = (row: Participation): EntityParticipation => ({
    ...released(row),
    implied_rules_enabled: true,
  });
  const released = (row: Participation): ReleasedParticipation => ({
    participation_id: row.id,
    revision: 1,
    entity_id: row.entityId,
    event_id: row.eventId,
    role_key: row.roleKey,
    role_label: row.roleLabel,
    headline: row.headline,
    editorial_order: row.editorialOrder,
  });
  const byOrder = (a: Participation, b: Participation) =>
    a.editorialOrder - b.editorialOrder ||
    a.entityId.localeCompare(b.entityId) ||
    a.id.localeCompare(b.id);
  const summaryOf = (event: Row) => ({
    event_id: event.id as string,
    revision: 1,
    title: event.title as string,
    kind: event.kind as string,
    display_class: event.display_class as string,
  });

  /**
   * The 300 who fill the big event are entities a point lookup finds (the lists of the home page
   * read `people` only). The last of them is a group, so the cast has both kinds.
   */
  const fillers = (): (ContentWorld['people'][number] & { type: string })[] =>
    Array.from({ length: BIG_PARTICIPANTS }, (_, index) => ({
      id: bigParticipant(index),
      life: id(3000 + index),
      slug: `fighter-${String(index)}`,
      name: `Fighter ${String(index)}`,
      ongoing: false,
      type: index === BIG_PARTICIPANTS - 1 ? 'group' : 'person',
    }));
  const everyone = () => [...people.map((person) => ({ ...person, type: 'person' })), ...fillers()];
  const typeOf = (entityId: string) =>
    everyone().find((person) => person.id === entityId)?.type ?? 'person';
  const nameOf = (entityId: string) =>
    everyone().find((person) => person.id === entityId)?.name ?? '';
  const ROLES = new Map([
    ['combatant', { label: 'Combatant', timingProperty: 'exists_during' as const }],
    ['companion', { label: 'Companion', timingProperty: 'exists_during' as const }],
    ['witness', { label: 'Witness', timingProperty: 'exists_during' as const }],
    ['subject', { label: 'Subject', timingProperty: 'exists_during' as const }],
    ['participant', { label: 'Participant', timingProperty: 'exists_during' as const }],
  ]);
  /** What a participants query keeps: one role, and names or roles that contain the text. */
  const keeps = (row: Participation, filters: ParticipantFilters | undefined) =>
    (filters?.role === undefined || row.roleKey === filters.role) &&
    (filters?.query === undefined ||
      normalizeSearchText(nameOf(row.entityId)).includes(filters.query) ||
      `${row.roleLabel ?? ''} ${ROLES.get(row.roleKey)?.label ?? ''}`
        .toLowerCase()
        .includes(filters.query));

  const content: PublicContentRepo = {
    entityIdentities: (_release, ids) =>
      Promise.resolve(
        people
          .filter((person) => ids.includes(person.id))
          .map((person) => ({
            id: person.id,
            slug: person.slug,
            entity_type: 'person',
            lifespan_event_id: person.life,
          })),
      ),
    entities: (_release, ids) =>
      Promise.resolve(
        everyone()
          .filter((person) => ids.includes(person.id))
          .map((person) => ({
            id: person.id,
            slug: person.slug,
            entity_type: person.type,
            lifespan_event_id: person.life,
            version: {
              revision: 1,
              display_name: person.name,
              names: (person.version?.names ?? { version: 1, english: person.name }) as never,
              aliases: person.version?.aliases ?? [],
              summary: person.version?.summary ?? null,
              ...about(person.id === ALI ? ALI_ABOUT : null, {
                entities: [],
                events: [],
                sources: [],
                assets: [],
              }),
              is_ongoing: person.ongoing,
              honorific_key: person.version?.honorificKey ?? null,
              avatar_key: person.version?.avatarKey ?? null,
            },
          })),
      ),
    eventSummaries: (_release, ids) =>
      Promise.resolve(events.filter((event) => ids.includes(event.id as string)).map(summaryOf)),
    eventDetail: (_release, eventId) => {
      const event = events.find((candidate) => candidate.id === eventId);
      return Promise.resolve(
        event === undefined
          ? null
          : {
              ...summaryOf(event),
              slug: event.slug as string,
              title_ar: null,
              summary: eventId === HIJRA ? HIJRA_SUMMARY : null,
              place_id: null,
              look: 'default',
              ...doc(eventId === HIJRA ? HIJRA_BODY : null, {
                entities: [ALI],
                events: [],
                sources: [],
                assets: [],
              }),
            },
      );
    },
    // An event is created in the order the scenario lists it, whatever its id.
    eventCreation: (ids) =>
      Promise.resolve(
        new Map(
          events.flatMap((event, index) =>
            ids.includes(event.id as string)
              ? [
                  [
                    event.id as string,
                    `2026-12-01T10:00:${String(index).padStart(2, '0')}+00:00`,
                  ] as const,
                ]
              : [],
          ),
        ),
      ),
    eventAttachments: () => Promise.resolve([]),
    eventIdsOfClass: (_release, displayClass) =>
      Promise.resolve(
        events
          .filter((event) => event.display_class === displayClass)
          .map((event) => event.id as string),
      ),
    // What the builder wrote, filtered as the repository's query filters it.
    searchDocuments: (_release, words) =>
      Promise.resolve(
        world.searchDocuments
          .filter((document) =>
            words.every(
              (word) => document.name_search.includes(word) || document.body_search.includes(word),
            ),
          )
          .map((document) => ({
            type: document.target_type as SearchGroup,
            id: document.target_id,
            label: document.label,
            nameSearch: document.name_search,
            bodySearch: document.body_search,
          })),
      ),
    // The passages the builder pinned, read as `tw_released_passages` and its two siblings read them.
    releasedPassages: (_release, filter) =>
      Promise.resolve(
        pinnedPassages(world)
          .filter(
            ({ version }) =>
              (filter.ids === undefined || filter.ids.includes(String(version.passage_id))) &&
              (filter.kind === undefined || version.kind === filter.kind) &&
              (filter.surah === undefined || version.surah === filter.surah) &&
              (filter.collectionKey === undefined ||
                version.collection_key === filter.collectionKey),
          )
          .map(({ version, slug }) => ({
            passage_id: String(version.passage_id),
            revision: Number(version.revision),
            slug,
            kind: String(version.kind),
            surah: version.surah as number | null,
            first_ayah: version.first_ayah as number | null,
            last_ayah: version.last_ayah as number | null,
            collection_key: version.collection_key as string | null,
            hadith_number: version.hadith_number as number | null,
            arabic: String(version.arabic),
            transliteration: version.transliteration as string | null,
            translation: String(version.translation),
            source_id: version.source_id as string | null,
            era_key: version.era_key as string | null,
          })),
      ),
    passageNote: (passageId, revision) => {
      const version = (world.tables.passage_versions ?? []).find(
        (row) => row.passage_id === passageId && row.revision === revision,
      );
      return Promise.resolve(
        version === undefined
          ? null
          : {
              note: (version.note ?? null) as never,
              note_schema_version: (version.note_schema_version ?? null) as number | null,
              note_refs: (version.note === null
                ? null
                : { entities: [], events: [], sources: [], assets: [] }) as never,
            },
      );
    },
    passageLinks: (_release, filter) => {
      const pinned = pinnedPassages(world);
      return Promise.resolve(
        (world.tables.passage_links ?? [])
          .filter(
            (link) =>
              pinned.some(
                ({ version }) =>
                  version.passage_id === link.passage_id &&
                  version.revision === link.passage_revision,
              ) &&
              (filter.passageIds === undefined ||
                filter.passageIds.includes(String(link.passage_id))) &&
              (filter.eventIds === undefined || filter.eventIds.includes(String(link.event_id))),
          )
          .map((link) => ({
            passage_id: String(link.passage_id),
            event_id: String(link.event_id),
            relation: String(link.relation),
            note: link.note as string | null,
          })),
      );
    },
    surahCounts: () => {
      const counts = new Map<number, number>();
      for (const { version } of pinnedPassages(world)) {
        if (version.kind === 'quran') {
          const surah = Number(version.surah);
          counts.set(surah, (counts.get(surah) ?? 0) + 1);
        }
      }
      return Promise.resolve(counts);
    },
    hadithCollections: (keys) =>
      Promise.resolve(
        (world.tables.hadith_collections ?? [])
          .filter((collection) => keys.includes(String(collection.key)))
          .map((collection) => ({
            key: String(collection.key),
            name_en: String(collection.name_en),
            name_ar: collection.name_ar as string | null,
          })),
      ),
    places: () => Promise.resolve([]),
    sources: (_release, ids) =>
      Promise.resolve(
        ids.includes(SOURCE)
          ? [
              {
                source_id: SOURCE,
                kind: 'book',
                title: 'Sira',
                author: null,
                locator: null,
                asset_id: null,
                url: null,
                note: null,
              },
            ]
          : [],
      ),
    sourcesOf: (_release, targets) =>
      Promise.resolve(
        new Map(
          targets
            .filter((target) => target.type === 'event')
            .map((target) => [
              `${target.type}:${target.id}`,
              [
                {
                  source_id: SOURCE,
                  kind: 'book',
                  title: 'Sira',
                  author: null,
                  locator: null,
                  asset_id: null,
                  citation_locator: null,
                  url: null,
                  note: null,
                },
              ],
            ]),
        ),
      ),
    dateRules: async (_release, eventIds) => {
      const { timingRules } = world.deps.repos;
      const versions = await timingRules.getCurrentManyForPlan(
        (await timingRules.list()).map((rule) => rule.id),
      );
      return versions
        .filter(
          (version) =>
            ['occurrence_window', 'endpoint_window'].includes(version.kind) &&
            eventIds.includes(version.event_a_id),
        )
        .map((version) => ({
          rule_id: version.rule_id,
          revision: version.revision,
          kind: version.kind,
          event_a_id: version.event_a_id,
          event_a_endpoint: version.event_a_endpoint,
          source_precision: version.source_precision,
          normalization_state: version.normalization_state,
          original_text: version.original_text,
          definition: version.definition,
        }));
    },
    roles: (keys) => Promise.resolve(new Map([...ROLES].filter(([key]) => keys.includes(key)))),
    participations: (_release, entityIds, eventId) =>
      Promise.resolve(
        participations
          .filter(
            (row) =>
              entityIds.includes(row.entityId) &&
              (eventId === undefined || row.eventId === eventId),
          )
          // The order of `tw_released_participations`: entity, editorial order, event, participation.
          .sort(
            (a, b) =>
              a.entityId.localeCompare(b.entityId) ||
              a.editorialOrder - b.editorialOrder ||
              a.eventId.localeCompare(b.eventId) ||
              a.id.localeCompare(b.id),
          )
          .map(entityParticipation),
      ),
    participants: (_release, eventId, options) => {
      participantLimits.push(options.limit);
      const all = participations
        .filter(
          (row) =>
            row.eventId === eventId &&
            row.entityId !== options.exclude &&
            keeps(row, options.filters),
        )
        .sort(byOrder);
      const after: ParticipantPosition | undefined = options.after;
      const rest =
        after === undefined
          ? all
          : all.filter(
              (row) =>
                row.editorialOrder > after.editorialOrder ||
                (row.editorialOrder === after.editorialOrder &&
                  (row.entityId > after.entityId ||
                    (row.entityId === after.entityId && row.id > after.participationId))),
            );
      return Promise.resolve({
        items: rest.slice(0, options.limit).map(released),
        total: all.length,
      });
    },
    participantCounts: (_release, eventId, exclude) => {
      const counts = new Map<string, { n: number; first: number; type: string; role: string }>();
      for (const row of participations.filter(
        (candidate) => candidate.eventId === eventId && candidate.entityId !== exclude,
      )) {
        const type = typeOf(row.entityId);
        const key = `${row.roleKey}/${type}`;
        const so = counts.get(key);
        counts.set(key, {
          n: (so?.n ?? 0) + 1,
          first: Math.min(so?.first ?? row.editorialOrder, row.editorialOrder),
          type,
          role: row.roleKey,
        });
      }
      return Promise.resolve(
        [...counts.values()].map((count) => ({
          role_key: count.role,
          entity_type: count.type,
          n: count.n,
          first_order: count.first,
        })),
      );
    },
    participantsWithText: (_release, eventId) =>
      Promise.resolve([
        ...new Set(
          participations
            .filter(
              (row) => row.eventId === eventId && (row.headline !== null || row.narrative !== null),
            )
            .sort(byOrder)
            .map((row) => row.entityId),
        ),
      ]),
    subEventIds: (_release, eventId) =>
      Promise.resolve(
        containments.filter((rule) => rule.outer === eventId).map((rule) => rule.inner),
      ),
    narratives: (_release, ids): Promise<Narrative[]> => {
      narrativeRequests.push([...ids]);
      return Promise.resolve(
        participations
          .filter((row) => ids.includes(row.id) && row.narrative !== null)
          .map((row) => ({
            participation_id: row.id,
            narrative: (row.narrative?.doc ?? null) as never,
            narrative_schema_version: row.narrative?.schemaVersion ?? null,
            narrative_refs: { entities: [], events: [], sources: [], assets: [] } as never,
          })),
      );
    },
    pathsOfPerspective: (release, entityId) =>
      content
        .releasedPaths(release)
        .then((paths) => paths.filter((path) => path.perspective_entity_id === entityId)),
    releasedEntities: (release) =>
      content.entities(
        release,
        people.map((person) => person.id),
      ),
    releasedPath: (release, pathId) =>
      content
        .releasedPaths(release)
        .then((paths) => paths.find((path) => path.path_id === pathId) ?? null),
    lifespanOwners: (release, eventIds) =>
      content.entities(
        release,
        people.filter((person) => eventIds.includes(person.life)).map((person) => person.id),
      ),
    releasedPaths: (): Promise<ReleasedPath[]> =>
      Promise.resolve([
        {
          path_id: LIFE_OF_ALI_PATH,
          title: 'The life of Ali',
          summary: 'Ali, from Badr to the Hijra.',
          perspective_entity_id: ALI,
          items: [
            { ...NO_NOTE, item_id: id(51), position: 0, event_id: BADR, endpoint: null },
            { ...NO_NOTE, item_id: id(52), position: 1, event_id: HIJRA, endpoint: null },
          ],
        },
      ]),
    featuredComparisons: () =>
      Promise.resolve([
        {
          featured_comparison_id: FEATURED,
          title: 'The first two caliphs',
          entity_ids: [ABU_BAKR, ALI],
          mode: 'lanes',
          display_calendars: ['hijri', 'ce'],
          view_window: null,
        },
      ]),
  };
  return content;
}

const NO_REFS = { entities: [], events: [], sources: [], assets: [] };

export const TWO_ROADS = id(70);

/** A path with a note, a step read as someone else, one end of a life, and an event twice. */
export const twoRoads: ReleasedPath = {
  path_id: TWO_ROADS,
  title: 'Two roads',
  summary: 'The way out, and the first battle.',
  perspective_entity_id: ALI,
  items: [
    {
      item_id: id(71),
      position: 0,
      event_id: HIJRA,
      endpoint: null,
      perspective_entity_id: null,
      narrative: accountOf(textNode('He left by night.')).doc,
      narrative_schema_version: 1,
      narrative_refs: NO_REFS,
    },
    { ...NO_NOTE, item_id: id(72), position: 1, event_id: BADR, endpoint: null },
    { ...NO_NOTE, item_id: id(73), position: 2, event_id: ALI_LIFE, endpoint: 'start' },
    {
      ...NO_NOTE,
      item_id: id(74),
      position: 3,
      event_id: HIJRA,
      endpoint: null,
      perspective_entity_id: ABU_BAKR,
    },
    { ...NO_NOTE, item_id: id(75), position: 4, event_id: ABU_BAKR_LIFE, endpoint: 'end' },
  ],
};

/** The scenario's repositories, but `path` is the one path the release has. */
export function withPath(scenario: Scenario, path: ReleasedPath): PublicDeps {
  const { content } = scenario.deps.repos;
  return {
    ...scenario.deps,
    repos: {
      ...scenario.deps.repos,
      content: {
        ...content,
        releasedPath: (_release, pathId) => Promise.resolve(pathId === path.path_id ? path : null),
      },
    },
  };
}
