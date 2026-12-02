import 'server-only';

import { entityNamesV1Schema, honorifics } from '@/shared/conventions';
import type { EntityNamesV1 } from '@/shared/conventions';
import type { DeriveLookup } from '@/shared/editor';
import { normalizeSearchText } from '@/shared/helpers';

/**
 * What the shared editor functions (`deriveRichText`) need from the database, and the search
 * text of names. The workspace edit service builds them when a text is saved (M20) and the
 * release builder rebuilds them when a release is built (M21), so this is the one place that
 * says how an entity's name forms and an honorific's English form are read.
 */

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

/** `name_search` and `title_search`: the normalized forms, one string. */
export function searchTextOf(forms: readonly string[]): string {
  return normalizeSearchText(forms.join(' '));
}

/** What a mention of an entity reads as: its transliterated name, and every alias. */
export function lookupEntry(
  displayName: string,
  aliases: readonly string[],
  names: Partial<EntityNamesV1> | null,
) {
  return {
    transliteration: names?.transliteration ?? displayName,
    aliases: nameTexts(displayName, aliases, names),
  };
}

/** `lookupEntry` of an entity version row. A names payload that does not parse is left out. */
export function lookupEntryOfVersion(version: {
  readonly display_name: string;
  readonly aliases: readonly string[];
  readonly names: unknown;
}) {
  const names = entityNamesV1Schema.safeParse(version.names);
  return lookupEntry(version.display_name, version.aliases, names.success ? names.data : null);
}

export const HONORIFIC_FORMS: DeriveLookup['honorifics'] = Object.fromEntries(
  Object.entries(honorifics).map(([key, honorific]) => [key, { english: honorific.forms.english }]),
);
