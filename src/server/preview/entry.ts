import 'server-only';

import { PREVIEW_RELEASE, hrefs } from '@/shared/model';

/**
 * Where the "Preview" link of the author's header opens (M70): the weave of the first life of
 * the workspace, or `null` when it has none. The link is the plain way into the preview; the
 * editors have their own, for what they edit.
 */
export async function previewEntryHref(repos: {
  readonly entities: { readonly list: () => Promise<readonly { readonly id: string }[]> };
}): Promise<string | null> {
  const [first] = await repos.entities.list();
  return first === undefined
    ? null
    : hrefs.comparison(PREVIEW_RELEASE, { entities: [first.id], mode: 'lanes' });
}
