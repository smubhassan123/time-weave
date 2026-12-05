import { describe, expect, it } from 'vitest';

import type { ReleaseVerification } from '@/shared/model';
import { strings } from '@/shared/strings';

import { verificationLines } from './release-verification';

const text = strings.author.workspace.releases.verify;
const ASSET = '00000000-0000-4000-8000-000000000030';

const found = (patch: Partial<ReleaseVerification>): ReleaseVerification => ({
  release: 3,
  groups: 12,
  reproduced: true,
  mismatches: [],
  missingAssets: [],
  ...patch,
});

describe('what the restore check shows', () => {
  it('says how many groups were compared when the release reproduces', () => {
    expect(verificationLines(found({}))).toEqual([
      'Reproduces exactly: 12 groups of events were recompiled and compared, and every file is there.',
    ]);
  });

  it('lists every difference and every file that is missing, in words', () => {
    expect(
      verificationLines(
        found({
          reproduced: false,
          mismatches: [{ kind: 'bounds', message: 'The stored windows of event X differ.' }],
          missingAssets: [{ assetId: ASSET, reason: 'no_file' }],
        }),
      ),
    ).toEqual([
      text.notReproduced,
      'The stored windows of event X differ.',
      `File ${ASSET}: missing from storage.`,
    ]);
  });
});
