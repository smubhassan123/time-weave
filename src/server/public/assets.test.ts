import { describe, expect, it } from 'vitest';

import { AppError } from '@/server/http';
import type { ReleasedAsset } from '@/server/repo';
import type { PublishedRelease } from '@/server/repo/public-release';

import { getReleasedFile } from './assets';

const RELEASE = { id: 'r1', number: 3 } as unknown as PublishedRelease;
const HELD: ReleasedAsset = {
  storage_key: 'assets/a1',
  media_type: 'image/png',
  content_hash: 'h',
};

/** The repositories of a release that holds one asset, `a1`, whose file is in the bucket. */
function repos(options: { stored?: boolean } = {}) {
  const asked: string[] = [];
  return {
    asked,
    assets: {
      released: (releaseId: string, assetId: string) => {
        asked.push(`${releaseId}/${assetId}`);
        return Promise.resolve(assetId === 'a1' ? HELD : null);
      },
    },
    files: {
      download: (key: string) =>
        Promise.resolve(options.stored === false ? null : new Uint8Array([key.length])),
    },
  };
}

describe('serving a file of a release (plan 13.1)', () => {
  it('serves the file of an asset the release holds, with its own type', async () => {
    const memory = repos();
    expect(await getReleasedFile(memory, RELEASE, 'a1')).toEqual({
      bytes: new Uint8Array([9]),
      mediaType: 'image/png',
    });
    expect(memory.asked).toEqual(['r1/a1']);
  });

  it('answers 404 for an asset the release does not hold, and never reads a file for it', async () => {
    let read = false;
    const memory = repos();
    const failure: unknown = await getReleasedFile(
      {
        assets: memory.assets,
        files: {
          download: () => {
            read = true;
            return Promise.resolve(null);
          },
        },
      },
      RELEASE,
      'a2',
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(AppError);
    expect((failure as AppError).code).toBe('not_found');
    expect(read).toBe(false);
  });

  it('answers 404 when the file is not in the bucket', async () => {
    const failure: unknown = await getReleasedFile(repos({ stored: false }), RELEASE, 'a1').catch(
      (error: unknown) => error,
    );
    expect((failure as AppError).code).toBe('not_found');
  });
});
