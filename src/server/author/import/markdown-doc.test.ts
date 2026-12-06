import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { checkWorkspace } from '@/server/release';

import { createImportWorld, importRequest, sequentialIds } from './testing/import-world';

import { importFrom } from './index';

const STARTER = readFileSync(
  new URL('../../../../data/starter-dataset.json', import.meta.url),
  'utf8',
);
const DOC = readFileSync(
  new URL('../../../../docs/markdown-event-format.md', import.meta.url),
  'utf8',
);

/** The file of "A complete example" in the format's documentation. */
function worked(): string {
  const after = DOC.slice(DOC.indexOf('## A complete example'));
  const open = after.indexOf('```markdown\n') + '```markdown\n'.length;
  return after.slice(open, after.indexOf('\n```\n', open) + 1);
}

describe('the worked example of docs/markdown-event-format.md', () => {
  it('imports with no errors against the starter dataset, and drops again unchanged', async () => {
    const { repos, world, workspace } = createImportWorld();
    world.place('50000000-0000-4000-8000-000000000001', 'Mecca');
    world.place('50000000-0000-4000-8000-000000000002', 'Badr');
    const ids = sequentialIds();
    await importFrom(repos, importRequest('starter-dataset.json', 'json', STARTER), ids);

    const file = importRequest('events.md', 'markdown', worked());
    const preview = await importFrom(repos, { ...file, preview: true }, ids);
    expect(preview.errors).toEqual([]);
    expect(preview.status).toBe('previewed');

    const response = await importFrom(repos, file, ids);
    expect(response.errors).toEqual([]);
    expect(response.status).toBe('imported');
    expect(response.events.map((event) => [event.slug, event.outcome])).toEqual([
      ['first-revelation-ibn-ishaq', 'added'],
      ['badr-ibn-ishaq', 'added'],
      ['the-digging-of-the-trench', 'added'],
    ]);
    // Seven people and groups in their roles, five dates, and the books the example names once each.
    expect(response.added).toMatchObject({ event: 3, participation: 7, rule: 4, source: 1 });
    expect(response.flagged).toEqual([]);
    expect((await checkWorkspace(repos)).status).toBe('consistent');

    const applied = workspace.applied.length;
    const again = await importFrom(repos, file, ids);
    expect(again.status).toBe('unchanged');
    expect(workspace.applied).toHaveLength(applied);
  });
});
