import { beforeAll, describe, expect, it } from 'vitest';

import type { PublicDeps } from './deps';
import { dateSources, listedSources } from './sources';
import { SOURCE, createScenario } from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const linked = {
  source_id: SOURCE,
  kind: 'book',
  title: 'Sira',
  author: null,
  locator: null,
  asset_id: null,
  url: null,
  note: null,
  citation_locator: 'p. 12',
};

describe('the sources a page lists', () => {
  it('lists a source that only a text cites, though no record links it (FU-175)', async () => {
    const texts = [{ entities: [], events: [], sources: [SOURCE], assets: [] }];
    const sources = await listedSources(scenario.deps, scenario.release, [], texts);

    expect(sources).toEqual([
      expect.objectContaining({ id: SOURCE, title: 'Sira', citationLocator: null, pdfHref: null }),
    ]);
  });

  it('lists a linked source once, with where the record cites it, though a text cites it too', async () => {
    const texts = [{ entities: [], events: [], sources: [SOURCE], assets: [] }];
    const sources = await listedSources(scenario.deps, scenario.release, [linked], texts);

    expect(sources).toEqual([expect.objectContaining({ id: SOURCE, citationLocator: 'p. 12' })]);
  });

  it('lists nothing for a text that cites nothing', async () => {
    expect(await listedSources(scenario.deps, scenario.release, [], [null])).toEqual([]);
  });

  it('links the file of a source only when the release holds it', async () => {
    const FILE = '00000000-0000-4000-8000-0000000000f9';
    const withFile = { ...linked, asset_id: FILE };
    const file = { storage_key: 'assets/x', media_type: 'application/pdf', content_hash: 'h' };
    const releasing = (released: typeof file | null): PublicDeps => ({
      ...scenario.deps,
      repos: {
        ...scenario.deps.repos,
        assets: { released: () => Promise.resolve(released) },
      },
    });
    const held = releasing(file);
    const notHeld = releasing(null);

    const [shown] = await listedSources(held, scenario.release, [withFile], []);
    const [hidden] = await listedSources(notHeld, scenario.release, [withFile], []);
    expect(shown?.pdfHref).toContain(FILE);
    expect(hidden?.pdfHref).toBeNull();
  });

  it('shows under a date the sources its rules cite, each once, with where they cite it', async () => {
    const RULE_A = '00000000-0000-4000-8000-0000000000a1';
    const RULE_B = '00000000-0000-4000-8000-0000000000a2';
    const deps = {
      ...scenario.deps,
      repos: {
        ...scenario.deps.repos,
        content: {
          ...scenario.deps.repos.content,
          sourcesOf: () =>
            Promise.resolve(
              new Map([
                [`timing_rule:${RULE_A}`, [linked]],
                [`timing_rule:${RULE_B}`, [{ ...linked, citation_locator: 'p. 99' }]],
              ]),
            ),
        },
      },
    };
    const rules = [RULE_A, RULE_B].map((rule_id) => ({ rule_id, revision: 1 }));

    const sources = await dateSources(deps, scenario.release, rules as never);
    expect(sources).toEqual([expect.objectContaining({ id: SOURCE, citationLocator: 'p. 12' })]);
    expect(await dateSources(deps, scenario.release, [])).toEqual([]);
  });
});
