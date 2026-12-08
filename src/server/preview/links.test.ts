import { beforeAll, describe, expect, it } from 'vitest';

import {
  ALI,
  BADR,
  HIJRA,
  LIFE_OF_ALI_PATH,
  PASSAGE_BADR,
  createScenario,
} from '@/server/public/testing/memory-public';
import { previewRelease } from '@/server/repo/public-release';
import { id } from '@/server/workspace/testing/builders';

import { createPreviewLinks } from './links';
import { readyPlanOf } from './testing/preview-scenario';

const RELEASE = previewRelease();
let links: ReturnType<typeof createPreviewLinks>;
beforeAll(async () => {
  links = createPreviewLinks((await readyPlanOf(await createScenario())).manifest);
});

describe('the old links of the preview', () => {
  it('holds the items of the plan, among any ids', async () => {
    expect(await links.pinnedAmong(RELEASE, 'entity', [ALI, id(900)])).toEqual(new Set([ALI]));
    expect(await links.pinnedAmong(RELEASE, 'event', [HIJRA, BADR, id(900)])).toEqual(
      new Set([HIJRA, BADR]),
    );
    expect(await links.pinnedAmong(RELEASE, 'reading_path', [LIFE_OF_ALI_PATH])).toEqual(
      new Set([LIFE_OF_ALI_PATH]),
    );
    expect(await links.pinnedAmong(RELEASE, 'passage', [PASSAGE_BADR])).toEqual(
      new Set([PASSAGE_BADR]),
    );
  });

  it('finds an item by its id or its slug, never archived, always pinned at its own id', async () => {
    const byId = await links.trail(RELEASE, 'entity', { id: ALI });
    expect(byId).toEqual({ id: ALI, archived: false, pinned: ALI });
    const slug = (await readyPlanOf(await createScenario())).manifest.entities.find(
      ({ row }) => row.id === ALI,
    )?.row.slug;
    expect(slug).toBeTruthy();
    expect(await links.trail(RELEASE, 'entity', { slug: slug ?? '' })).toEqual(byId);
  });

  it('leads nowhere for an item the plan does not hold', async () => {
    expect(await links.trail(RELEASE, 'event', { id: id(900) })).toBeNull();
    expect(await links.trail(RELEASE, 'entity', { slug: 'nobody' })).toBeNull();
  });

  it('has no earlier edition to take a title from', async () => {
    expect(await links.lastTitle('entity', ALI)).toBeNull();
  });
});
