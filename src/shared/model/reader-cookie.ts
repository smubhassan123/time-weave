import { z } from 'zod';

import { idSchema } from './primitives';

/**
 * The reader cookie: the one first-party cookie of MVP 1. It holds the reader's display
 * settings, the place they stopped in each life or path, and the events they have read. The
 * browser reads and writes it; public routes never do (they are cached per release), and
 * nothing in it is sent to the database (plan 12.2 keeps that for MVP 2).
 */

export const READER_COOKIE_NAME = 'tw_reader';
export const READER_COOKIE_VERSION = 1;

/** Every display setting with its allowed values; the first value is not necessarily the default. */
export const displaySettingValues = {
  dates: ['ah-ce', 'ce-ah', 'ah', 'ce'],
  ages: ['lunar', 'solar'],
  honorific: ['ligature', 'english', 'abbreviation'],
  names: ['transliteration', 'arabic', 'both'],
  theme: ['light', 'dark', 'system'],
} as const;

export type DisplaySettingKey = keyof typeof displaySettingValues;

/** The settings in the order the panel shows them. */
export const displaySettingKeys = Object.keys(displaySettingValues) as DisplaySettingKey[];

export const defaultDisplaySettings = {
  dates: 'ah-ce',
  ages: 'lunar',
  honorific: 'ligature',
  names: 'transliteration',
  theme: 'system',
} as const satisfies Record<DisplaySettingKey, string>;

/** A bad value falls back to its own default, so one bad field does not reset the rest. */
export const displaySettingsSchema = z.object({
  dates: z.enum(displaySettingValues.dates).catch(defaultDisplaySettings.dates),
  ages: z.enum(displaySettingValues.ages).catch(defaultDisplaySettings.ages),
  honorific: z.enum(displaySettingValues.honorific).catch(defaultDisplaySettings.honorific),
  names: z.enum(displaySettingValues.names).catch(defaultDisplaySettings.names),
  theme: z.enum(displaySettingValues.theme).catch(defaultDisplaySettings.theme),
});

export type DisplaySettings = z.infer<typeof displaySettingsSchema>;

/**
 * The display choices a link may carry (plan 9.6: the display calendars and the year type for
 * ages). A value that is not allowed is left out, so a bad link opens with the reader's own
 * choice instead of failing.
 */
export const displayOverridesSchema = z.object({
  dates: z.enum(displaySettingValues.dates).optional().catch(undefined),
  ages: z.enum(displaySettingValues.ages).optional().catch(undefined),
});

export type DisplayOverrides = z.infer<typeof displayOverridesSchema>;

/** The settings a page shows: the reader's own, except where the link being read says otherwise. */
export function withOverrides(
  settings: DisplaySettings,
  overrides: DisplayOverrides,
): DisplaySettings {
  return {
    ...settings,
    dates: overrides.dates ?? settings.dates,
    ages: overrides.ages ?? settings.ages,
  };
}

/** The most places the cookie remembers: one per life or path, most recent first. */
export const PROGRESS_LIMIT = 10;
/** The most read marks the cookie remembers, most recent first. */
export const READ_MARKS_LIMIT = 200;
const TITLE_LIMIT = 80;

/** A saved title is a snapshot for the "Continue reading" label, so it is cut to a short line. */
function trimTitle(title: string): string {
  const letters = Array.from(title.trim());
  return letters.length <= TITLE_LIMIT
    ? letters.join('')
    : `${letters.slice(0, TITLE_LIMIT - 1).join('')}…`;
}

/**
 * Where a reader stopped, as the MVP 2 `reader_progress` row names it (plan 12.3, ADR 0002):
 * the scope (a life or a path) and its id, the `target` they stopped at (an event id in a life,
 * a step's item id in a path), its 1-based `position`, and the release it was read in. Progress
 * finds its scope again by id in a newer release. `title` is the event's title when it was read.
 * Order in the list stands for `updated_at`.
 */
export const readerProgressSchema = z.object({
  scope: z.enum(['life', 'path']),
  id: idSchema,
  target: idSchema,
  position: z.int().min(1),
  release: z.int().min(1),
  title: z.string().transform(trimTitle),
});

export type ReaderProgress = z.infer<typeof readerProgressSchema>;

/** A read mark is the first 8 hex digits of the event's id: short, and enough to tell events apart. */
const readMarkSchema = z.string().regex(/^[0-9a-f]{8}$/);

export function readMarkOf(eventId: string): string {
  return eventId.slice(0, 8).toLowerCase();
}

/** Keeps the entries that parse and drops the rest, so one bad entry never loses the others. */
function lenientList<T extends z.ZodType>(entry: T) {
  return z
    .array(entry.nullable().catch(null))
    .transform((items) => items.filter((item): item is z.infer<T> => item !== null))
    .catch([]);
}

export const readerCookieSchema = z.object({
  v: z.literal(READER_COOKIE_VERSION),
  settings: displaySettingsSchema.catch(() => ({ ...defaultDisplaySettings })),
  progress: lenientList(readerProgressSchema).transform((entries) =>
    entries
      .filter(
        (entry, index) =>
          entries.findIndex((other) => other.scope === entry.scope && other.id === entry.id) ===
          index,
      )
      .slice(0, PROGRESS_LIMIT),
  ),
  read: lenientList(readMarkSchema).transform((marks) =>
    [...new Set(marks)].slice(0, READ_MARKS_LIMIT),
  ),
});

export type ReaderCookie = z.infer<typeof readerCookieSchema>;

/** Any value in, a valid cookie out: unknown shapes and old versions give the defaults. */
export function parseReaderCookie(value: unknown): ReaderCookie {
  const parsed = readerCookieSchema.safeParse(value);
  return parsed.success ? parsed.data : readerCookieSchema.parse({ v: READER_COOKIE_VERSION });
}

type HonorificForms = Record<(typeof displaySettingValues.honorific)[number], string>;

/**
 * What the browser needs to turn saved progress into a link in the current release: each life
 * and path of it by id, with its name and how many events or steps it has. The server builds it
 * from the release; the cookie never leaves the browser.
 */
export interface ContinueIndex {
  readonly lives: Readonly<
    Record<
      string,
      {
        readonly name: string;
        readonly arabic?: string | undefined;
        readonly honorific?: HonorificForms | undefined;
        readonly total: number;
      }
    >
  >;
  readonly paths: Readonly<Record<string, { readonly title: string; readonly total: number }>>;
}
