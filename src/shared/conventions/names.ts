import { z } from 'zod';

import { nonBlankSchema, personNamePartSchema } from '@/shared/model';
import type { PersonNamePart } from '@/shared/model';

import { containsHonorific } from './honorifics';

/** Any character of the Arabic script (letters, marks, and presentation forms). */
const ARABIC_SCRIPT = /\p{Script=Arabic}/u;

/** True when the text has a character of the Arabic script, so it is set in Arabic type. */
export function containsArabicScript(text: string): boolean {
  return ARABIC_SCRIPT.test(text);
}

/**
 * The messages of the two name checks. They are for developers and logs; the editor words them
 * for the author (`strings.author.entity.nameErrors`) by matching on these.
 */
export const nameIssues = {
  honorific: 'Names never contain an honorific; choose an honorific key instead',
  notArabic: 'Expected the name in Arabic script',
} as const;

/** Any text a name can hold: not blank, and no honorific in any display form. */
const nameText = nonBlankSchema.refine((text) => !containsHonorific(text), {
  error: nameIssues.honorific,
});

const arabicName = nameText.refine(containsArabicScript, {
  error: nameIssues.notArabic,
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

/** The name parts only a person has, in the order the editor shows them (plan 11.2). */
export const personNameParts = personNamePartSchema.options;
export type { PersonNamePart };

/** Every text form of an entity's name: its display name, aliases, and the names payload. */
export function nameTexts(
  displayName: string,
  aliases: readonly string[],
  names: Partial<EntityNamesV1> | null,
): string[] {
  const forms = Object.entries(names ?? {}).flatMap(([key, value]) =>
    key !== 'version' && typeof value === 'string' ? [value] : [],
  );
  return [...new Set([displayName, ...aliases, ...forms])];
}

/**
 * How a mention of an entity reads: its transliterated name (its display name when it has none)
 * and its Arabic name when it has one. The renderer, publishing, and the editor's preview all
 * take a mention's name from here.
 */
export function mentionNames(
  displayName: string,
  names: Partial<EntityNamesV1> | null,
): { transliteration: string; arabic?: string } {
  const transliteration = names?.transliteration ?? displayName;
  return names?.arabic === undefined
    ? { transliteration }
    : { transliteration, arabic: names.arabic };
}
