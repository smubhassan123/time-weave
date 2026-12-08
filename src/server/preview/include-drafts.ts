import 'server-only';

import { cookies } from 'next/headers';

import { PREVIEW_PATH } from '@/shared/model';

/**
 * Whether the preview includes drafts (M70): the author's own choice, kept in a cookie that is
 * only ever sent to the preview's addresses, so no public page can read it. The preview
 * includes drafts unless it was turned off.
 */
export const INCLUDE_DRAFTS_COOKIE = 'tw_preview_drafts';

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export async function includeDraftsSetting(): Promise<boolean> {
  return (await cookies()).get(INCLUDE_DRAFTS_COOKIE)?.value !== 'off';
}

export async function saveIncludeDrafts(include: boolean): Promise<void> {
  (await cookies()).set(INCLUDE_DRAFTS_COOKIE, include ? 'on' : 'off', {
    path: PREVIEW_PATH,
    httpOnly: true,
    sameSite: 'strict',
    maxAge: ONE_YEAR_SECONDS,
  });
}
