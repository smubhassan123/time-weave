import type { DateWords } from '@/shared/calendar';

/**
 * An event of weave v2's list of everyone's events (M94), as a row shows it: its years in both
 * calendars (`null` only for an event with no date, which the list never holds), its title, and
 * up to three of the people who took part by name with how many more there were.
 */
export interface EveryoneEvent {
  readonly id: string;
  readonly title: string;
  readonly years: DateWords | null;
  readonly names: readonly string[];
  readonly more: number;
}
