import { z } from 'zod';

/** Every record id is a database uuid. */
export const idSchema = z.uuid();

/** Plain text that is not empty or only spaces (the database's `btrim(x) <> ''` checks). */
export const nonBlankSchema = z.string().refine((text) => text.trim() !== '', {
  error: 'Expected text that is not blank',
});

/** A lowercase key such as an honorific key, an imagery policy, or a page look. */
export const identifierSchema = z.string().regex(/^[a-z][a-z0-9_-]*$/);

/** A role key such as `stayed-behind`. */
export const roleKeySchema = z.string().regex(/^[a-z]+(-[a-z]+)*$/);

/** The two points every event has (plan 5.7). */
export const endpointSchema = z.enum(['start', 'end']);
export type Endpoint = z.infer<typeof endpointSchema>;

/** The part of a person's name a form is (plan 11.2): given name, lineage, kunya, title, affiliation. */
export const personNamePartSchema = z.enum(['ism', 'nasab', 'kunya', 'laqab', 'nisba']);
export type PersonNamePart = z.infer<typeof personNamePartSchema>;

/** A date in both calendars as the pages word it (`DateWords`); `ah` is `null` where there are no Hijri words. */
export const dateWordsSchema = z.strictObject({ ah: z.string().nullable(), ce: z.string() });

export const entityTypeSchema = z.enum(['person', 'polity', 'group']);
export type EntityType = z.infer<typeof entityTypeSchema>;

/** A readable URL part (the database's slug check). Routes resolve by id, so a slug may change. */
export const slugSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/** `ready` items may enter a release; `draft` items may not (plan 7.4). */
export const readinessSchema = z.enum(['ready', 'draft']);
export type Readiness = z.infer<typeof readinessSchema>;

/** The display calendars a reader can choose (plan 5.2): Hijri (AH) and CE. */
export const displayCalendarSchema = z.enum(['hijri', 'ce']);
export type DisplayCalendar = z.infer<typeof displayCalendarSchema>;

/** How a comparison draws its lives: one lane each, or merged into one line. */
export const comparisonModeSchema = z.enum(['lanes', 'merged']);
