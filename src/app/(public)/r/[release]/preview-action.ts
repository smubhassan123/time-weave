'use server';

import { requireAuthor } from '@/server/auth';
import { saveIncludeDrafts } from '@/server/preview';

/** The preview bar's switch (M70): keeps whether the preview includes drafts, for the author alone. */
export async function setIncludeDraftsAction(include: boolean): Promise<void> {
  await requireAuthor();
  await saveIncludeDrafts(include);
}
