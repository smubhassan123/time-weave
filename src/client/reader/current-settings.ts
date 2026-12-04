import { displayOverridesOf, withOverrides } from '@/shared/model';
import type { DisplaySettings } from '@/shared/model';

import { readReaderCookie } from './reader-cookie';

/**
 * The display settings in force on this page: the reader's own, except where the address being
 * read says otherwise (a shared link's `dates` and `ages`). Browser only.
 */
export function currentSettings(): DisplaySettings {
  return withOverrides(
    readReaderCookie(document.cookie).settings,
    displayOverridesOf(window.location.search),
  );
}
