import { dateWindow, emptyDateForm, slugOf } from '@/shared/authoring';
import type { DateForm } from '@/shared/authoring';
import { slugSchema } from '@/shared/model';
import type {
  ComparisonEditorData,
  DisplayCalendar,
  FeaturedComparisonVersion,
  NumrangeBounds,
  Readiness,
} from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.featured.editor;

/** The calendars a comparison can ask readers for, in the order they lead when both are listed. */
export const DISPLAY_CALENDARS: readonly DisplayCalendar[] = ['hijri', 'ce'];

/**
 * Where the weave opens: nowhere in particular (the app chooses), the window the comparison is
 * saved with (kept as it is: a stored window cannot be turned back into the dates it was typed
 * as), or dates entered now.
 */
export type WindowChoice =
  | { readonly kind: 'none' }
  | { readonly kind: 'kept'; readonly bounds: NumrangeBounds }
  | { readonly kind: 'entered'; readonly form: DateForm };

/** The featured comparison editor's form: strings and flags, no model objects but the window. */
export interface FeaturedForm {
  readonly title: string;
  readonly summary: string;
  /** Typed once, when the comparison is created; empty makes one from the title. */
  readonly slug: string;
  readonly readiness: Readiness;
  /** The lives in lane order. */
  readonly entityIds: readonly string[];
  readonly mode: FeaturedComparisonVersion['mode'];
  readonly window: WindowChoice;
  readonly calendars: readonly DisplayCalendar[];
}

export interface FeaturedFormErrors {
  readonly title?: string;
  readonly slug?: string;
  readonly lives?: string;
  readonly calendars?: string;
  readonly window?: string;
}

export const hasFeaturedErrors = (errors: FeaturedFormErrors): boolean =>
  Object.values(errors).some((message) => message !== undefined);

/** A new comparison: empty, a draft, one lane each, in the default calendars. */
export function newFeaturedForm(): FeaturedForm {
  return {
    title: '',
    summary: '',
    slug: '',
    readiness: 'draft',
    entityIds: [],
    mode: 'lanes',
    window: { kind: 'none' },
    calendars: DISPLAY_CALENDARS,
  };
}

/** A window to enter: between two dates, since a window with one date is a single bucket. */
export const newWindowForm = (): DateForm => ({ ...emptyDateForm(), mode: 'between' });

export function formOfComparison(data: ComparisonEditorData): FeaturedForm {
  const { version } = data;
  return {
    title: version.title,
    summary: version.summary ?? '',
    slug: '',
    readiness: data.readiness,
    entityIds: version.entityIds,
    mode: version.mode,
    window:
      version.viewWindow === null ? { kind: 'none' } : { kind: 'kept', bounds: version.viewWindow },
    calendars: version.displayCalendars,
  };
}

export const sameFeaturedForm = (a: FeaturedForm, b: FeaturedForm): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * The window of the choice as a bound object (ADR 0003), worked out by the calendar module from
 * the dates the author entered. A date that gives no bound (an approximate or pending one) cannot
 * open a weave and is refused.
 */
export function windowOfChoice(
  choice: WindowChoice,
):
  | { readonly ok: true; readonly window: NumrangeBounds | null }
  | { readonly ok: false; readonly message: string } {
  return choice.kind === 'entered'
    ? dateWindow(choice.form)
    : { ok: true, window: choice.kind === 'kept' ? choice.bounds : null };
}

/** What is wrong with the form; a saved comparison keeps the slug it has, so only a new one is checked for it. */
export function validateFeaturedForm(form: FeaturedForm, isNew: boolean): FeaturedFormErrors {
  const window = windowOfChoice(form.window);
  const slug = form.slug.trim();
  return {
    ...(form.title.trim() === '' ? { title: text.errors.title } : {}),
    ...(isNew && slug !== '' && !slugSchema.safeParse(slug).success
      ? { slug: text.errors.slug }
      : {}),
    ...(form.entityIds.length === 0 ? { lives: text.errors.lives } : {}),
    ...(form.calendars.length === 0 ? { calendars: text.errors.calendars } : {}),
    ...(window.ok ? {} : { window: window.message }),
  };
}

/**
 * The stored version of a form that has passed `validateFeaturedForm`: a blank summary is none,
 * and the calendars lead in the order of `DISPLAY_CALENDARS`.
 */
export function versionOfFeaturedForm(form: FeaturedForm): FeaturedComparisonVersion {
  const window = windowOfChoice(form.window);
  const summary = form.summary.trim();
  return {
    title: form.title.trim(),
    summary: summary === '' ? null : summary,
    entityIds: [...form.entityIds],
    mode: form.mode,
    viewWindow: window.ok ? window.window : null,
    displayCalendars: DISPLAY_CALENDARS.filter((calendar) => form.calendars.includes(calendar)),
  };
}

/** The address of a new comparison: the one typed, else one made from the title. */
export const slugOfFeaturedForm = (form: FeaturedForm, comparisonId: string): string =>
  form.slug.trim() === '' ? slugOf(form.title, comparisonId, 'comparison') : form.slug.trim();
