'use client';

import { currentSettings } from '@/client/reader/current-settings';
import { strings } from '@/shared/strings';

import { ShareButton } from './share-button';
import { namesList } from './weave/share-summary';

/**
 * Weave v2's Share button (M85): the link says which lives are in the weave and the dates it
 * carries. It always follows the latest release unless the address pins one, so its dialog offers
 * no "Keep this exact edition", as reader v2's does (M80).
 */
export function WeaveV2Share({ names }: { readonly names: readonly string[] }) {
  return (
    <ShareButton
      pinnable={false}
      summary={() => [namesList(names), strings.share.v2.dates[currentSettings().dates]]}
    />
  );
}
