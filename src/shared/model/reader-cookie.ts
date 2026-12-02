import { z } from 'zod';

/**
 * The reader cookie: the one first-party cookie of MVP 1. It holds the reader's display
 * settings today, and M35 adds reading progress next to them. The browser reads and writes
 * it; public routes never do (they are cached per release).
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

export const readerCookieSchema = z.object({
  v: z.literal(READER_COOKIE_VERSION),
  settings: displaySettingsSchema.catch(() => ({ ...defaultDisplaySettings })),
});

export type ReaderCookie = z.infer<typeof readerCookieSchema>;

/** Any value in, a valid cookie out: unknown shapes and old versions give the defaults. */
export function parseReaderCookie(value: unknown): ReaderCookie {
  const parsed = readerCookieSchema.safeParse(value);
  return parsed.success ? parsed.data : readerCookieSchema.parse({ v: READER_COOKIE_VERSION });
}
