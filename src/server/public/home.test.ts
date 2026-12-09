import { beforeAll, describe, expect, it } from 'vitest';

import type { EntityRecord } from '@/server/repo/public-content';
import type { PublicResolvedEvent } from '@/server/repo/public-timing';
import { id } from '@/server/workspace/testing/builders';
import { getCalendar } from '@/shared/calendar';
import { honorifics } from '@/shared/conventions';

import type { PublicDeps } from './deps';
import { getHome } from './home';
import {
  ABU_BAKR,
  ALI,
  ALI_LIFE,
  CAROL,
  DAVE,
  DAVE_LIFE,
  FEATURED,
  LIFE_OF_ALI_PATH,
  createScenario,
} from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const home = (deps: PublicDeps = scenario.deps) => getHome(deps, scenario.release);

/** The scenario with some of its repositories replaced. */
function withRepos(
  content: Partial<PublicDeps['repos']['content']>,
  timing: Partial<PublicDeps['repos']['timing']> = {},
): PublicDeps {
  const { repos } = scenario.deps;
  return {
    ...scenario.deps,
    repos: {
      ...repos,
      content: { ...repos.content, ...content },
      timing: { ...repos.timing, ...timing },
    },
  };
}

/** The scenario's own people with changes to some of them. */
function people(change: (entity: EntityRecord) => Partial<EntityRecord>) {
  return async () => {
    const found = await scenario.deps.repos.content.releasedEntities(scenario.release);
    return found.map((entity) => ({ ...entity, ...change(entity) }));
  };
}

const julian = getCalendar('julian');
const resolvedLife = (eventId: string, startYear: number, endYear: number) =>
  ({
    eventId,
    start: julian.toAxis({ precision: 'year', year: startYear }),
    end: julian.toAxis({ precision: 'year', year: endYear }),
  }) as PublicResolvedEvent;

describe('the home page data', () => {
  it('lists the lives with the most events first, then by name', async () => {
    const { tabs } = await home();
    expect(tabs.map((tab) => tab.type)).toEqual(['person']);
    // Ali takes part in four events but one is his own chapter, so he has three to read, the
    // count of his contents; Carol has four, Abu Bakr three, Dave none.
    expect(tabs[0]?.lives.map((life) => [life.name, life.events])).toEqual([
      ['Carol', 4],
      ['Abu Bakr', 3],
      ['Ali', 3],
      ['Dave', 0],
    ]);
  });

  it('shows no lifespan where the release has no date, and never a made-up one', async () => {
    const [first] = (await home()).tabs;
    expect(first?.lives.every((life) => life.lifespan === null)).toBe(true);
  });

  it('keeps the tabs of the kinds that have lives, people first', async () => {
    const deps = withRepos({
      releasedEntities: people((entity) => ({
        entity_type: { [ALI]: 'group', [CAROL]: 'polity' }[entity.id] ?? entity.entity_type,
      })),
    });
    const { tabs } = await home(deps);
    expect(tabs.map((tab) => [tab.type, tab.lives.map((life) => life.name)])).toEqual([
      ['person', ['Abu Bakr', 'Dave']],
      ['polity', ['Carol']],
      ['group', ['Ali']],
    ]);
  });

  it('hides a tab that has no lives', async () => {
    const deps = withRepos({
      releasedEntities: people((entity) => ({ entity_type: 'polity', slug: entity.slug })),
    });
    expect((await home(deps)).tabs.map((tab) => tab.type)).toEqual(['polity']);
  });

  it('shows at most eight lives a tab, but indexes every life', async () => {
    const many = Array.from({ length: 12 }, (_, n): EntityRecord => ({
      id: id(3000 + n),
      slug: `life-${String(n)}`,
      entity_type: 'person',
      lifespan_event_id: id(4000 + n),
      version: {
        revision: 1,
        display_name: `Life ${String(100 + n)}`,
        names: { version: 1, english: `Life ${String(n)}` },
        aliases: [],
        summary: null,
        about: null,
        about_schema_version: null,
        about_refs: null,
        is_ongoing: false,
        honorific_key: null,
        avatar_key: null,
      },
    }));
    const result = await home(withRepos({ releasedEntities: () => Promise.resolve(many) }));
    expect(result.tabs[0]?.lives).toHaveLength(8);
    expect(result.tabs[0]?.lives.map((life) => life.name)).toEqual(
      many.slice(0, 8).map((entity) => entity.version.display_name),
    );
    expect(Object.keys(result.index.lives)).toHaveLength(12);
  });

  it('names a life in both scripts with its honorific forms', async () => {
    const deps = withRepos({
      releasedEntities: people((entity) =>
        entity.id === ALI
          ? {
              version: {
                ...entity.version,
                display_name: 'ʿAlī',
                names: { version: 1, english: 'Ali', arabic: 'علي' },
                summary: 'Raised in the Prophet’s house; the fourth caliph.',
                honorific_key: 'companion',
                avatar_key: null,
              },
            }
          : {},
      ),
    });
    const ali = (await home(deps)).tabs[0]?.lives.find((life) => life.id === ALI);
    expect(ali).toMatchObject({
      name: 'ʿAlī',
      arabic: 'علي',
      summary: 'Raised in the Prophet’s house; the fourth caliph.',
      honorific: honorifics.companion.forms,
    });
    expect(ali).toMatchObject({ entityType: 'person', honorificKey: 'companion', avatarKey: null });
    const abuBakr = (await home(deps)).tabs[0]?.lives.find((life) => life.id === ABU_BAKR);
    expect(abuBakr?.arabic).toBeUndefined();
    expect(abuBakr?.honorific).toBeUndefined();
    expect(abuBakr).toMatchObject({ entityType: 'person', honorificKey: null, avatarKey: null });
  });

  it('gives the years of a life in both calendars from the release’s own windows', async () => {
    const deps = withRepos(
      {},
      { resolved: () => Promise.resolve([resolvedLife(ALI_LIFE, 661, 725)]) },
    );
    const ali = (await home(deps)).tabs[0]?.lives.find((life) => life.id === ALI);
    // A Julian year runs across two Hijri years, and the sighting tolerance widens each end.
    expect(ali?.lifespan).toEqual({ ce: '661 CE – 725 CE', ah: '40–41 AH – 106–107 AH' });
  });

  it('shows only the side of a life the release knows', async () => {
    const start = julian.toAxis({ precision: 'year', year: 570 });
    const deps = withRepos(
      {},
      {
        resolved: () =>
          Promise.resolve([
            {
              ...resolvedLife(ALI_LIFE, 570, 0),
              start,
              end: { lower: null, lowerInclusive: false, upper: null, upperInclusive: false },
            },
          ]),
      },
    );
    const ali = (await home(deps)).tabs[0]?.lives.find((life) => life.id === ALI);
    expect(ali?.lifespan).toEqual({ ce: 'b. 570 CE', ah: null });
  });

  it('shows an ongoing life as since its start, without an end', async () => {
    const deps = withRepos(
      {
        releasedEntities: people((entity) =>
          entity.id === DAVE ? { version: { ...entity.version, is_ongoing: true } } : {},
        ),
      },
      { resolved: () => Promise.resolve([resolvedLife(DAVE_LIFE, 661, 725)]) },
    );
    const dave = (await home(deps)).tabs[0]?.lives.find((life) => life.id === DAVE);
    expect(dave?.lifespan?.ce).toBe('661 CE –');
  });

  it('lists the featured weaves of the release with a link that opens them', async () => {
    const { weaves } = await home();
    expect(weaves).toEqual([
      {
        id: FEATURED,
        title: 'The first two caliphs',
        href: `/r/1/weave?entities=${ABU_BAKR},${ALI}&mode=lanes`,
        count: 2,
        kind: 'lives',
      },
    ]);
  });

  it('calls a weave of polities by that word, and keeps the lane order and the mode', async () => {
    const deps = withRepos({
      releasedEntities: people(() => ({ entity_type: 'polity' })),
      featuredComparisons: () =>
        Promise.resolve([
          {
            featured_comparison_id: FEATURED,
            title: 'Two empires',
            entity_ids: [CAROL, ALI, DAVE],
            mode: 'merged',
            display_calendars: ['hijri', 'ce'],
            view_window: null,
          },
        ]),
    });
    expect((await home(deps)).weaves[0]).toMatchObject({
      href: `/r/1/weave?entities=${CAROL},${ALI},${DAVE}&mode=merged`,
      count: 3,
      kind: 'polities',
    });
  });

  it('opens a featured weave at the window the author stored', async () => {
    const deps = withRepos({
      featuredComparisons: () =>
        Promise.resolve([
          {
            featured_comparison_id: FEATURED,
            title: 'The first two caliphs',
            entity_ids: [ABU_BAKR, ALI],
            mode: 'lanes',
            display_calendars: ['hijri', 'ce'],
            view_window: {
              lower: '-1000',
              lowerInclusive: true,
              upper: '2000',
              upperInclusive: false,
            },
          },
        ]),
    });
    expect((await home(deps)).weaves[0]?.href).toBe(
      `/r/1/weave?entities=${ABU_BAKR},${ALI}&mode=lanes&from=-1000&to=2000`,
    );
  });

  it.each([
    [['ce', 'hijri'], 'ce-ah'],
    [['hijri'], 'ah'],
    [['ce'], 'ce'],
  ] as const)(
    'asks a weave’s readers for the calendars the author listed (%j), and for nothing by default',
    async (calendars, dates) => {
      const deps = withRepos({
        featuredComparisons: () =>
          Promise.resolve([
            {
              featured_comparison_id: FEATURED,
              title: 'Dated by CE',
              entity_ids: [ABU_BAKR, ALI],
              mode: 'lanes',
              display_calendars: [...calendars],
              view_window: null,
            },
          ]),
      });
      expect((await home(deps)).weaves[0]?.href).toBe(
        `/r/1/weave?entities=${ABU_BAKR},${ALI}&mode=lanes&dates=${dates}`,
      );
    },
  );

  it('lists the author’s tellings with their number of events', async () => {
    expect((await home()).paths).toEqual([
      {
        id: LIFE_OF_ALI_PATH,
        title: 'The life of Ali',
        href: `/r/1/paths/${LIFE_OF_ALI_PATH}`,
        events: 2,
      },
    ]);
  });

  it('indexes every life and path of the release for “Continue reading”', async () => {
    const { index } = await home();
    expect(Object.keys(index.lives).sort()).toEqual([ABU_BAKR, ALI, CAROL, DAVE].sort());
    expect(index.lives[ALI]).toMatchObject({ name: 'Ali', total: 3 });
    // The index is only what "Continue reading" needs: nothing about the avatar.
    expect(Object.keys(index.lives[ALI] ?? {})).not.toContain('entityType');
    expect(index.paths[LIFE_OF_ALI_PATH]).toEqual({ title: 'The life of Ali', total: 2 });
  });

  it('is empty, not an error, for a release with no lives, weaves, or paths', async () => {
    const deps = withRepos({
      releasedEntities: () => Promise.resolve([]),
      releasedPaths: () => Promise.resolve([]),
      featuredComparisons: () => Promise.resolve([]),
    });
    expect(await home(deps)).toEqual({
      release: 1,
      tabs: [],
      weaves: [],
      paths: [],
      index: { lives: {}, paths: {} },
    });
  });

  it('holds no reader data and nothing that is not plain JSON, so a cache can keep it', async () => {
    const result = await home();
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });
});
