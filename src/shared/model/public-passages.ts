import { z } from 'zod';

import {
  collectionKeySchema,
  passageKindSchema,
  passageReferenceSchema,
} from './passage-reference';
import { passageEraKeySchema, passageRelationSchema } from './passages';
import { idSchema, nonBlankSchema, slugSchema } from './primitives';
import { eventSummarySchema, releaseNumberSchema, sourceSchema } from './public-api';
import { REVELATION_PLACES } from './quran-surahs';

/**
 * The Quran and hadith routes of the public read API (M53): the surahs, a surah's passages, a
 * hadith collection's, and one passage. Every object is strict, like the rest of the public
 * responses. A passage takes its time from the events it is linked to, so there is no date of
 * its own here: each event carries its resolved timing, and an event with no bounds stays
 * undated.
 */

/** `{surah}` in `/quran/{surah}`: digits. Whether it is a surah of the Quran is the service's 404. */
export const surahParamSchema = z
  .string()
  .regex(/^[0-9]{1,3}$/)
  .transform(Number);

/** `{collection}` in `/hadith/{collection}`: a collection's key, such as `abu-dawud`. */
export const collectionParamSchema = collectionKeySchema;

/** An event a passage is tied to: how, why (the note on the link), and the event with its timing. */
export const passageEventSchema = z.strictObject({
  relation: passageRelationSchema,
  note: nonBlankSchema.nullable(),
  event: eventSummarySchema,
});
export type PassageEvent = z.infer<typeof passageEventSchema>;

/**
 * The era a passage is placed in when no event is. `event` is the period event that defines the
 * era in the release (the release has it, or the passage is not published), with its timing.
 */
export const passageEraSchema = z.strictObject({
  key: passageEraKeySchema,
  name: nonBlankSchema,
  event: eventSummarySchema.nullable(),
});
export type PassageEra = z.infer<typeof passageEraSchema>;

/**
 * A passage as a list shows it. `events` are in time order, the undated ones last, and are empty
 * for a passage that is placed in an `era` or not placed at all. The text is the author's own
 * translation: nothing is bundled.
 */
export const passageEntrySchema = z.strictObject({
  id: idSchema,
  slug: slugSchema,
  kind: passageKindSchema,
  reference: passageReferenceSchema,
  /** The reference as it is written: "33:9-10", "Bukhari 3041". */
  referenceText: nonBlankSchema,
  arabic: nonBlankSchema,
  transliteration: nonBlankSchema.nullable(),
  translation: nonBlankSchema,
  events: z.array(passageEventSchema),
  era: passageEraSchema.nullable(),
});
export type PassageEntry = z.infer<typeof passageEntrySchema>;

/** `GET /r/{release}/passages/{id}`: a passage with its source and its note. */
export const passageResponseSchema = z.strictObject({
  release: releaseNumberSchema,
  passage: passageEntrySchema.extend({
    source: sourceSchema.nullable(),
    noteHtml: z.string().nullable(),
    /** The sources the note cites, listed with the passage's own. */
    noteSources: z.array(sourceSchema),
  }),
});
export type PassageResponse = z.infer<typeof passageResponseSchema>;

/** A surah and how many passages of it the release has. */
export const surahSummarySchema = z.strictObject({
  number: z.int().min(1).max(114),
  nameAr: nonBlankSchema,
  nameEn: nonBlankSchema,
  ayahCount: z.int().min(1),
  revelation: z.enum(REVELATION_PLACES),
  passageCount: z.int().min(0),
});
export type SurahSummary = z.infer<typeof surahSummarySchema>;

/** `GET /r/{release}/quran`: all 114 surahs, in order, with the number of passages the release has of each. */
export const quranResponseSchema = z.strictObject({
  release: releaseNumberSchema,
  surahs: z.array(surahSummarySchema).length(114),
});
export type QuranResponse = z.infer<typeof quranResponseSchema>;

/** `GET /r/{release}/quran/{surah}`: the surah's passages by first ayah, then last ayah. */
export const surahResponseSchema = z.strictObject({
  release: releaseNumberSchema,
  surah: surahSummarySchema,
  passages: z.array(passageEntrySchema),
});
export type SurahResponse = z.infer<typeof surahResponseSchema>;

const hadithCollectionNamesSchema = z.strictObject({
  key: collectionKeySchema,
  nameEn: nonBlankSchema,
  nameAr: nonBlankSchema.nullable(),
});

/** `GET /r/{release}/hadith/{collection}`: the collection's passages by hadith number. */
export const hadithResponseSchema = z.strictObject({
  release: releaseNumberSchema,
  collection: hadithCollectionNamesSchema,
  passages: z.array(passageEntrySchema),
});
export type HadithResponse = z.infer<typeof hadithResponseSchema>;

/** `GET /r/{release}/hadith`: the collections the release has a passage of, by name, with how many. */
export const hadithIndexResponseSchema = z.strictObject({
  release: releaseNumberSchema,
  collections: z.array(hadithCollectionNamesSchema.extend({ passageCount: z.int().min(1) })),
});
export type HadithIndexResponse = z.infer<typeof hadithIndexResponseSchema>;
