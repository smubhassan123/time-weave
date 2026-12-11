import type { DateWords } from '@/shared/calendar';

/**
 * An event of weave v2's list of everyone's events (M94), as a row shows it: its years in both
 * calendars (`null` only for an event with no date, which the list never holds), its title, and
 * up to three of the people who took part by name (with their honorific) with how many more there were.
 */
export interface EveryoneEvent {
  readonly id: string;
  readonly title: string;
  readonly years: DateWords | null;
  /** Each with the key of its honorific, when the person has one. */
  readonly names: readonly { readonly name: string; readonly honorificKey: string | null }[];
  readonly more: number;
}
