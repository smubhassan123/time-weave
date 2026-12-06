import 'server-only';

import { canonicalJson } from '@/server/helpers/canonical-hash';
import { compareText } from '@/shared/helpers';
import { parseReference } from '@/shared/model';
import type { CollectionNames, PassageLink, PassageReference } from '@/shared/model';

/** Whether two references are the same text: the same hadith, or the same run of ayahs (an import's match, not the editor's overlap). */
export const sameReference = (a: PassageReference, b: PassageReference): boolean =>
  canonicalJson(a) === canonicalJson(b);

/** "Qur'an", "Quran", or "Qurʾān" at the start of a quotation's reference, with any apostrophe. */
const QURAN_WORD = /^qur['’ʼʾʿ`]?[aā]n\s*/iu;

/** The reference a quotation's reference text names ("Qur'an 33:10", "Bukhari 3041"), or `null`. */
export const referenceOfQuotation = (
  text: string,
  collections: CollectionNames,
): PassageReference | null => parseReference(text.trim().replace(QURAN_WORD, ''), collections);

/** The links in one order, so two sets of links are compared without regard to the order given. */
export const sortedLinks = (links: readonly PassageLink[]): PassageLink[] =>
  [...links].sort((a, b) =>
    compareText(`${a.eventId}:${a.relation}`, `${b.eventId}:${b.relation}`),
  );
