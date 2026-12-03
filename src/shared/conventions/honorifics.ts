import { z } from 'zod';

import type { displaySettingValues } from '@/shared/model';

/** The ways a reader can see an honorific: the setting's own values, never redefined here. */
export type HonorificForm = (typeof displaySettingValues.honorific)[number];

export interface Honorific {
  /** The author-facing choice in the person editor. */
  label: string;
  /** Honorifics for prophets: the imagery policy never lets these entities have pictures. */
  isProphet: boolean;
  /** The text for each display form. Readers choose the form; it is never stored in a name. */
  forms: Record<HonorificForm, string>;
}

/** The honorific keys stored in `entity_versions.honorific_key` (plan 11.3). */
export const honorifics = {
  'the-prophet': {
    label: 'The Prophet ﷺ',
    isProphet: true,
    forms: {
      ligature: 'ﷺ',
      english: 'peace and blessings be upon him',
      abbreviation: '(pbuh)',
    },
  },
  prophet: {
    label: 'Another prophet (ʿalayhi al-salām)',
    isProphet: true,
    forms: {
      ligature: 'عليه السلام',
      english: 'peace be upon him',
      abbreviation: '(as)',
    },
  },
  companion: {
    label: 'Companion (raḍiya Allāhu ʿanhu)',
    isProphet: false,
    forms: {
      ligature: 'رضي الله عنه',
      english: 'may God be pleased with him',
      abbreviation: '(ra)',
    },
  },
  'companion-female': {
    label: 'Female companion (raḍiya Allāhu ʿanhā)',
    isProphet: false,
    forms: {
      ligature: 'رضي الله عنها',
      english: 'may God be pleased with her',
      abbreviation: '(ra)',
    },
  },
} as const satisfies Record<string, Honorific>;

export type HonorificKey = keyof typeof honorifics;

export const honorificKeySchema = z.enum(
  Object.keys(honorifics) as [HonorificKey, ...HonorificKey[]],
);

/**
 * Every honorific's display forms by key: the table the renderer (`RenderContext.honorifics`)
 * and the editor are given, so both read the forms from here and nowhere else.
 */
export const honorificForms: Readonly<Record<string, Honorific['forms']>> = Object.fromEntries(
  Object.entries(honorifics).map(([key, honorific]) => [key, honorific.forms]),
);

/** Honorific text that is not one of the four display forms, but must also stay out of names. */
const extraHonorificText = ['ﷻ', 'صلى الله عليه وسلم'];

/** Every text that marks an honorific, in lower case for matching. */
export const honorificTexts: readonly string[] = [
  ...Object.values(honorifics).flatMap((honorific) => Object.values(honorific.forms)),
  ...extraHonorificText,
].map((text) => text.toLowerCase());

/** True when the text has an honorific in any display form (Latin forms match any case). */
export function containsHonorific(text: string): boolean {
  const lower = text.toLowerCase();
  return honorificTexts.some((form) => lower.includes(form));
}
