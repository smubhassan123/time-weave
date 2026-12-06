import { fillTemplate } from '@/shared/helpers';
import {
  ayahRangeProblem,
  isPlacedOnce,
  passageEraKeySchema,
  passageVersionSchema,
  surahOf,
} from '@/shared/model';
import type {
  PassageEditorData,
  PassageKind,
  PassageReference,
  PassageVersion,
  Readiness,
} from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.passage.editor.errors;

/**
 * The passage editor's form (M54), as the author fills it in: strings, as typed, with the note
 * as the rich-text editor reports it. `passage-edit.ts` turns it into a workspace edit.
 */
export interface PassageForm {
  readonly kind: PassageKind;
  /** The surah number as typed. */
  readonly surah: string;
  readonly firstAyah: string;
  /** Left empty for one ayah. */
  readonly lastAyah: string;
  readonly collectionKey: string;
  readonly number: string;
  readonly arabic: string;
  readonly transliteration: string;
  readonly translation: string;
  /** A source's id, or empty for none. */
  readonly sourceId: string;
  /** `meccan-phase` or `medinan-phase`, or empty for none. */
  readonly eraKey: string;
  readonly note: PassageVersion['note'];
  readonly readiness: Readiness;
}

export interface PassageFormErrors {
  readonly surah?: string;
  readonly firstAyah?: string;
  readonly lastAyah?: string;
  readonly collection?: string;
  readonly number?: string;
  readonly arabic?: string;
  readonly translation?: string;
  readonly placement?: string;
}

export const hasPassageErrors = (errors: PassageFormErrors): boolean =>
  Object.values(errors).some((message) => message !== undefined);

/** A new passage: a Qur’an verse, with nothing else yet, a draft. */
export const newPassageForm = (kind: PassageKind = 'quran'): PassageForm => ({
  kind,
  surah: '',
  firstAyah: '',
  lastAyah: '',
  collectionKey: '',
  number: '',
  arabic: '',
  transliteration: '',
  translation: '',
  sourceId: '',
  eraKey: '',
  note: null,
  readiness: 'draft',
});

/** The form of a stored passage. */
export function formOfPassage(data: PassageEditorData): PassageForm {
  const { version, readiness } = data;
  const { reference } = version;
  return {
    ...newPassageForm(reference.kind),
    ...(reference.kind === 'quran'
      ? {
          surah: String(reference.surah),
          firstAyah: String(reference.firstAyah),
          lastAyah: reference.lastAyah === reference.firstAyah ? '' : String(reference.lastAyah),
        }
      : { collectionKey: reference.collectionKey, number: String(reference.number) }),
    arabic: version.arabic,
    transliteration: version.transliteration ?? '',
    translation: version.translation,
    sourceId: version.sourceId ?? '',
    eraKey: version.eraKey ?? '',
    note: version.note,
    readiness,
  };
}

/** The form with the note as the author last left it, where that is newer than the saved one. */
export function withNoteDraft(form: PassageForm, data: PassageEditorData): PassageForm {
  const draft = data.noteDraft;
  return draft === null
    ? form
    : { ...form, note: { schemaVersion: draft.schemaVersion, doc: draft.doc } };
}

/** A whole number from 1 as typed, or `null`. */
function wholeNumber(typed: string): number | null {
  const trimmed = typed.trim();
  return /^\d+$/.test(trimmed) && Number(trimmed) >= 1 ? Number(trimmed) : null;
}

/** What is wrong with the reference as typed, in words the author can act on. */
export function referenceProblems(
  form: PassageForm,
): Pick<PassageFormErrors, 'surah' | 'firstAyah' | 'lastAyah' | 'collection' | 'number'> {
  if (form.kind === 'hadith') {
    return {
      ...(form.collectionKey === '' ? { collection: text.collection } : {}),
      ...(wholeNumber(form.number) === null ? { number: text.number } : {}),
    };
  }
  const surah = wholeNumber(form.surah);
  const first = wholeNumber(form.firstAyah);
  const last = form.lastAyah.trim() === '' ? first : wholeNumber(form.lastAyah);
  const found = surah === null ? undefined : surahOf(surah);
  if (surah === null || found === undefined) {
    return { surah: text.surah };
  }
  if (first === null) {
    return { firstAyah: text.firstAyah };
  }
  if (last === null) {
    return { lastAyah: text.lastAyah };
  }
  const problem = ayahRangeProblem(surah, first, last);
  if (problem === 'backwards') {
    return { lastAyah: text.backwards };
  }
  if (problem === 'past_the_end') {
    // The first ayah may be the one that is past the end: it is the one to correct then.
    return {
      [first > found.ayahCount ? 'firstAyah' : 'lastAyah']: fillTemplate(text.pastTheEnd, {
        count: found.ayahCount,
      }),
    };
  }
  return {};
}

/** The reference the form states, or `null` while it states none (see `referenceProblems`). */
export function referenceOfForm(form: PassageForm): PassageReference | null {
  if (Object.keys(referenceProblems(form)).length > 0) {
    return null;
  }
  if (form.kind === 'hadith') {
    return { kind: 'hadith', collectionKey: form.collectionKey, number: Number(form.number) };
  }
  const firstAyah = Number(form.firstAyah);
  return {
    kind: 'quran',
    surah: Number(form.surah),
    firstAyah,
    lastAyah: form.lastAyah.trim() === '' ? firstAyah : Number(form.lastAyah),
  };
}

const orNull = (typed: string): string | null => (typed.trim() === '' ? null : typed.trim());

/**
 * Everything that stops a save, in words the author can act on. `linkCount` is how many events
 * the passage is linked to: a passage is placed by its links or by an era, never both.
 */
export function validatePassageForm(form: PassageForm, linkCount: number): PassageFormErrors {
  return {
    ...referenceProblems(form),
    ...(form.arabic.trim() === '' ? { arabic: text.arabic } : {}),
    ...(form.translation.trim() === '' ? { translation: text.translation } : {}),
    ...(isPlacedOnce(orNull(form.eraKey), linkCount) ? {} : { placement: text.placement }),
  };
}

/**
 * The version a valid form stands for (the caller has checked it with `validatePassageForm`);
 * what is blank is none. A hadith has no transliteration, whatever was typed before the kind
 * was chosen.
 */
export function versionOfPassageForm(form: PassageForm): PassageVersion {
  const reference = referenceOfForm(form);
  if (reference === null) {
    throw new Error('The form does not state a reference');
  }
  const era = passageEraKeySchema.safeParse(form.eraKey);
  return passageVersionSchema.parse({
    reference,
    arabic: form.arabic.trim(),
    transliteration: form.kind === 'quran' ? orNull(form.transliteration) : null,
    translation: form.translation.trim(),
    sourceId: orNull(form.sourceId),
    note: form.note,
    eraKey: era.success ? era.data : null,
  });
}

export const samePassageForm = (a: PassageForm, b: PassageForm): boolean =>
  JSON.stringify(a) === JSON.stringify(b);
