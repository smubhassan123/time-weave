import { beforeAll, describe, expect, it } from 'vitest';

import { getEvent } from '@/server/public/events';
import { getHome } from '@/server/public/home';
import { getLives } from '@/server/public/lives';
import { getHadithView, getPassageView, getSurahView } from '@/server/public/passage-views';
import { getHadithIndex, getQuran } from '@/server/public/passages';
import { getEventPeople } from '@/server/public/people';
import { getPerson } from '@/server/public/person';
import { getReadingContents, getReadingEvent } from '@/server/public/reading';
import { getReadingPath } from '@/server/public/reading-path';
import { getSearch } from '@/server/public/search';
import {
  ABU_BAKR,
  ALI,
  BADR,
  CAROL,
  HIJRA,
  LIFE_OF_ALI_PATH,
  PASSAGE_ANFAL,
  createScenario,
} from '@/server/public/testing/memory-public';
import type { Scenario } from '@/server/public/testing/memory-public';
import { getUndated } from '@/server/public/undated';
import { getWeave } from '@/server/public/weave';
import type { PublishedRelease } from '@/server/repo/public-release';
import { PREVIEW_RELEASE } from '@/shared/model';

import { previewOfScenario } from './testing/preview-scenario';

let scenario: Scenario;
let preview: Awaited<ReturnType<typeof previewOfScenario>>;
beforeAll(async () => {
  scenario = await createScenario();
  preview = await previewOfScenario(scenario);
});

/**
 * What differs by construction: the release's number, where its pages are (`/r/1` and
 * `/author/preview`), the ids a stored explanation was given, and a link to a weave: weave v2 is
 * the default, and the preview, which v2 cannot read, links the older weave instead.
 */
function normalized(value: unknown): unknown {
  const walk = (member: unknown): unknown => {
    if (Array.isArray(member)) {
      return member.map(walk);
    }
    if (typeof member === 'string' && /^(?:\/weaves\/v2\?|[^?]*\/weave\?)/.test(member)) {
      return 'a weave';
    }
    if (typeof member !== 'object' || member === null) {
      return member;
    }
    const entries = Object.entries(member).map(([key, inner]) => [key, walk(inner)] as const);
    const isExplanation = 'derivation' in member && 'id' in member;
    return Object.fromEntries(
      entries.map(([key, inner]) => [
        key,
        key === 'release' || key === 'explanationId' || (isExplanation && key === 'id') ? 0 : inner,
      ]),
    );
  };
  return walk(JSON.parse(JSON.stringify(value).replaceAll('/author/preview', '/r/1')));
}

type Deps = Awaited<ReturnType<typeof previewOfScenario>>['deps'];
type Read = (deps: Deps, release: PublishedRelease) => Promise<unknown>;

const request = {
  entities: [ALI, ABU_BAKR],
  from: undefined,
  to: undefined,
  mode: 'lanes' as const,
};

/** The reads the preview's pages make, each of which must answer as the published release does. */
const READS: readonly (readonly [string, Read])[] = [
  ['the weave of some lives', (deps, release) => getWeave(deps, release, request)],
  ['an event as a person', (deps, release) => getEvent(deps, release, HIJRA, ALI)],
  ['an event as everyone', (deps, release) => getEvent(deps, release, BADR, undefined)],
  ['the contents of a life', (deps, release) => getReadingContents(deps, release, ALI, 'time')],
  [
    'an event read in a life',
    (deps, release) => getReadingEvent(deps, release, BADR, { perspective: ALI, life: ALI }),
  ],
  ['the person page', (deps, release) => getPerson(deps, release, ALI)],
  ['the events of a life nothing dates', (deps, release) => getUndated(deps, release, CAROL)],
  ['the people of an event', (deps, release) => getEventPeople(deps, release, BADR, undefined)],
  ['the lives', (deps, release) => getLives(deps, release)],
  ['the home page', (deps, release) => getHome(deps, release)],
  ['a reading path', (deps, release) => getReadingPath(deps, release, LIFE_OF_ALI_PATH)],
  ['the Quran', (deps, release) => getQuran(deps, release)],
  ['a surah', (deps, release) => getSurahView(deps, release, 8)],
  ['the hadith', (deps, release) => getHadithIndex(deps, release)],
  ['a hadith collection', (deps, release) => getHadithView(deps, release, 'bukhari')],
  ['a passage', (deps, release) => getPassageView(deps, release, PASSAGE_ANFAL)],
  ['a search', (deps, release) => getSearch(deps, release, 'ali')],
  ['a search by a passage', (deps, release) => getSearch(deps, release, 'spoils')],
];

describe('the preview over the public scenario', () => {
  it.each(READS)('answers %s as the published release does', async (_name, read) => {
    const [published, previewed] = await Promise.all([
      read(scenario.deps, scenario.release),
      read(preview.deps, preview.release),
    ]);
    expect(normalized(previewed)).toEqual(normalized(published));
  });

  it('is a release of its own: the only number it knows is the preview’s', async () => {
    await expect(preview.deps.repos.release(PREVIEW_RELEASE)).resolves.toMatchObject({
      number: PREVIEW_RELEASE,
    });
    await expect(preview.deps.repos.release(1)).rejects.toMatchObject({ kind: 'not_found' });
  });
});
