import { beforeAll, describe, expect, it } from 'vitest';

import { HOME_LIVES_PER_TAB, getHome } from './home';
import { getLives, knownLifeIds, listedLives } from './lives';
import { ABU_BAKR, ALI, CAROL, DAVE, createScenario } from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

describe('every life of a release', () => {
  it('is the home page’s lives for each kind, with the most events first', async () => {
    const lives = await getLives(scenario.deps, scenario.release);
    expect(lives.release).toBe(1);
    expect(lives.tabs.map((tab) => tab.type)).toEqual(['person']);
    expect(lives.tabs[0]?.lives.map((life) => life.id)).toEqual([CAROL, ABU_BAKR, ALI, DAVE]);
    const home = (await getHome(scenario.deps, scenario.release)).tabs;
    expect(lives.tabs.map((tab) => tab.lives.map((life) => life.id))).toEqual(
      home.map((tab) => tab.lives.map((life) => life.id)),
    );
  });

  it('sends rows without summaries, and with the aliases the filter looks through', async () => {
    const lives = await getLives(scenario.deps, scenario.release);
    for (const life of lives.tabs.flatMap((tab) => tab.lives)) {
      expect(life).not.toHaveProperty('summary');
    }
    const aliases = Object.fromEntries(
      lives.tabs.flatMap((tab) => tab.lives.map((life) => [life.id, life.aliases])),
    );
    expect(aliases[ABU_BAKR]).toEqual(['al-Ṣiddīq']);
    expect(aliases[ALI]).toEqual([]);
  });

  it('leaves none out where the home page shows only the first few', async () => {
    expect(HOME_LIVES_PER_TAB).toBe(8);
    const lives = await getLives(scenario.deps, scenario.release);
    expect(lives.tabs.flatMap((tab) => tab.lives)).toHaveLength(4);
  });
});

describe('the lives a link names', () => {
  it('lists the lives of every kind in one list', async () => {
    const lives = await getLives(scenario.deps, scenario.release);
    expect(listedLives(lives).map((life) => life.id)).toEqual([CAROL, ABU_BAKR, ALI, DAVE]);
  });

  it('keeps the ids that are lives of the release, once each and in order, without those left out', async () => {
    const listed = listedLives(await getLives(scenario.deps, scenario.release));
    const nobody = '00000000-0000-4000-8000-0000000000ff';
    expect(knownLifeIds(listed, [DAVE, nobody, ALI, DAVE, ABU_BAKR])).toEqual([
      DAVE,
      ALI,
      ABU_BAKR,
    ]);
    expect(knownLifeIds(listed, [DAVE, ALI, ABU_BAKR], [ALI])).toEqual([DAVE, ABU_BAKR]);
  });
});
