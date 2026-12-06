import { fillTemplate } from '@/shared/helpers';
import { formatReference } from '@/shared/model';
import type { CollectionNames, PassageReference } from '@/shared/model';
import { strings } from '@/shared/strings';

import { slugOf } from './new-entity';

/**
 * How the author reads a passage's reference in lists, warnings, and what a quotation copies:
 * "Qur’an 33:9-10", "Bukhari 3041". A hadith's own name says what it is, a verse's number does not.
 */
export function passageLabel(reference: PassageReference, collections: CollectionNames): string {
  const text = formatReference(reference, collections);
  return reference.kind === 'quran'
    ? fillTemplate(strings.author.passage.quranLabel, { reference: text })
    : text;
}

/** The slug of a new passage: its kind and reference, and the start of its id ("quran-33-9-10-1a2b3c4d"). */
export const passageSlugOf = (
  reference: PassageReference,
  passageId: string,
  collections: CollectionNames,
): string =>
  slugOf(`${reference.kind} ${formatReference(reference, collections)}`, passageId, 'passage');
