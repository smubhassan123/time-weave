import { sourceVersionSchema } from '@/shared/model';
import type { SourceEditorData, SourceKind, SourceVersion } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.source.editor.errors;

/** The Sources editor's form: strings, as the author types them. Blank means none. */
export interface SourceForm {
  readonly kind: SourceKind;
  readonly title: string;
  readonly author: string;
  readonly locator: string;
  readonly url: string;
  readonly note: string;
  /** The uploaded PDF the source points at; empty for none. */
  readonly assetId: string;
}

export interface SourceFormErrors {
  readonly title?: string;
  readonly url?: string;
}

export const hasSourceErrors = (errors: SourceFormErrors): boolean =>
  Object.values(errors).some((message) => message !== undefined);

/** A new source: a book, with nothing else yet. */
export const newSourceForm = (): SourceForm => ({
  kind: 'book',
  title: '',
  author: '',
  locator: '',
  url: '',
  note: '',
  assetId: '',
});

export function formOfSource(data: SourceEditorData): SourceForm {
  const { version } = data;
  return {
    kind: version.kind,
    title: version.title,
    author: version.author ?? '',
    locator: version.locator ?? '',
    url: version.url ?? '',
    note: version.note ?? '',
    assetId: version.assetId ?? '',
  };
}

const orNull = (typed: string): string | null => (typed.trim() === '' ? null : typed.trim());

/** The version a form stands for; what is blank is none. */
export function versionOfSourceForm(form: SourceForm): SourceVersion {
  return {
    kind: form.kind,
    title: form.title.trim(),
    author: orNull(form.author),
    locator: orNull(form.locator),
    assetId: form.assetId === '' ? null : form.assetId,
    url: orNull(form.url),
    note: orNull(form.note),
  };
}

/** Everything that stops a save, in words the author can act on. */
export function validateSourceForm(form: SourceForm): SourceFormErrors {
  const version = sourceVersionSchema.safeParse(versionOfSourceForm(form));
  const fields = version.success ? [] : version.error.issues.map((issue) => issue.path[0]);
  return {
    ...(fields.includes('title') ? { title: text.title } : {}),
    ...(fields.includes('url') ? { url: text.url } : {}),
  };
}

export const sameSourceForm = (a: SourceForm, b: SourceForm): boolean =>
  JSON.stringify(a) === JSON.stringify(b);
