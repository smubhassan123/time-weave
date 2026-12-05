import { fillTemplate } from '@/shared/helpers';
import type { ReleaseVerification } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.workspace.releases.verify;

/** What the restore check found, as the lines the release list shows under the button. */
export function verificationLines(verification: ReleaseVerification): string[] {
  if (verification.reproduced) {
    return [fillTemplate(text.reproduced, { groups: verification.groups })];
  }
  return [
    text.notReproduced,
    ...verification.mismatches.map((mismatch) => mismatch.message),
    ...verification.missingAssets.map((asset) =>
      fillTemplate(text.file, { id: asset.assetId, reason: text.fileReasons[asset.reason] }),
    ),
  ];
}
