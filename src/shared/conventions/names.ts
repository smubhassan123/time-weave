import { z } from 'zod';

import { nonBlankSchema } from '@/shared/model';

import { containsHonorific } from './honorifics';

/** Any character of the Arabic script (letters, marks, and presentation forms). */
const ARABIC_SCRIPT = /\p{Script=Arabic}/u;

/** Any text a name can hold: not blank, and no honorific in any display form. */
const nameText = nonBlankSchema.refine((text) => !containsHonorific(text), {
  error: 'Names never contain an honorific; choose an honorific key instead',
});

const arabicName = nameText.refine((text) => ARABIC_SCRIPT.test(text), {
  error: 'Expected the name in Arabic script',
});

/**
 * Version 1 of the name payload stored in `entity_versions.names` (plan 11.2). It is strict:
 * an unknown key is rejected. The model's own `entityNamesSchema` only checks `version`
 * because the model does not know the conventions; writers parse with this one.
 *
 * - `ism` given name, `nasab` lineage ("ibn ʿUthmān ibn ʿĀmir"), `kunya` ("Abū Bakr"),
 *   `laqab` title ("al-Ṣiddīq"), `nisba` affiliation ("al-Taymī al-Qurashī"): one text each.
 * - `arabic` the full name in Arabic script, `transliteration` the full transliterated name.
 * - `english` the common English form, which readers see by default. Required.
 *
 * Polities and groups use the same shape with only `english`, `arabic`, and `transliteration`.
 */
export const entityNamesV1Schema = z.strictObject({
  version: z.literal(1),
  ism: nameText.optional(),
  nasab: nameText.optional(),
  kunya: nameText.optional(),
  laqab: nameText.optional(),
  nisba: nameText.optional(),
  arabic: arabicName.optional(),
  transliteration: nameText.optional(),
  english: nameText,
});
export type EntityNamesV1 = z.infer<typeof entityNamesV1Schema>;
