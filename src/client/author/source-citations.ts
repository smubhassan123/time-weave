import { fillTemplate } from '@/shared/helpers';
import { locatorSchema } from '@/shared/model';
import type { Citation, Operation, SourceKind, SourceOption, WorkspaceEdit } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.citations;

/** A source made from a cite control and not saved yet: it is written in the edit that cites it. */
export interface NewSource {
  readonly id: string;
  readonly kind: SourceKind;
  readonly title: string;
  readonly author: string | null;
}

/**
 * What a page's cite controls share: the sources a citation can point at (those in the workspace
 * and those made on this page) and the way to make a new one.
 */
export interface SourceCatalog {
  readonly sources: readonly SourceOption[];
  readonly add: (source: NewSource) => void;
}

/** A citation with the title of its source; a source that is gone from the list says so. */
export interface CitedSource {
  readonly id: string;
  readonly title: string;
  readonly locator: string | undefined;
}

/** The sources a record cites, in the order they were cited, each with its title and locator. */
export function citedSources(
  citations: readonly Citation[],
  sources: readonly SourceOption[],
): CitedSource[] {
  const titles = new Map(sources.map((source) => [source.id, source.title]));
  return citations.map((citation) => ({
    id: citation.sourceId,
    title: titles.get(citation.sourceId) ?? text.unlisted,
    locator: citation.locator,
  }));
}

/** The sources not cited yet: what "+ Cite" can add. */
export function uncitedSources(
  citations: readonly Citation[],
  sources: readonly SourceOption[],
): SourceOption[] {
  const cited = new Set(citations.map((citation) => citation.sourceId));
  return sources.filter((source) => !cited.has(source.id));
}

/** A source is cited once: citing it again changes nothing. */
export const withCitation = (
  citations: readonly Citation[],
  sourceId: string,
): readonly Citation[] =>
  citations.some((citation) => citation.sourceId === sourceId)
    ? citations
    : [...citations, { sourceId }];

export const withoutCitation = (
  citations: readonly Citation[],
  sourceId: string,
): readonly Citation[] => citations.filter((citation) => citation.sourceId !== sourceId);

/** The longest locator, as typed; the model trims it and refuses a longer one. */
export const locatorError = (typed: string): string | undefined =>
  typed.trim() === '' || locatorSchema.safeParse(typed).success ? undefined : text.locatorTooLong;

/**
 * Where in the source the citation points, kept as typed so a space between words survives the
 * keystroke ("p. 12"); none when blank. The model trims it on save. A locator the model would
 * refuse (too long) is kept too, so the author sees it and the save says why.
 */
export function withLocator(
  citations: readonly Citation[],
  sourceId: string,
  typed: string,
): readonly Citation[] {
  return citations.map((citation) =>
    citation.sourceId !== sourceId
      ? citation
      : typed.trim() === ''
        ? { sourceId }
        : { sourceId, locator: typed },
  );
}

/** "Cited: Al-Ṭabarī, Ibn Hishām, p. 12", or `null` for a record that cites nothing. */
export function citedLine(
  citations: readonly Citation[],
  sources: readonly SourceOption[],
): string | null {
  return citations.length === 0
    ? null
    : fillTemplate(text.cited, {
        titles: citedSources(citations, sources)
          .map((source) =>
            source.locator === undefined ? source.title : `${source.title}, ${source.locator}`,
          )
          .join('; '),
      });
}

/** What the "+ New source" form holds while it is typed. */
export interface NewSourceForm {
  readonly kind: SourceKind;
  readonly title: string;
  readonly author: string;
}

export const emptyNewSourceForm = (): NewSourceForm => ({ kind: 'book', title: '', author: '' });

export type NewSourcePlan =
  | { readonly ok: true; readonly source: NewSource }
  | { readonly ok: false; readonly message: string };

/** The source a typed form makes, with the id it is allocated, or what is missing. */
export function planNewSource(form: NewSourceForm, id: string): NewSourcePlan {
  const title = form.title.trim();
  if (title === '') {
    return { ok: false, message: text.newSource.errors.title };
  }
  const author = form.author.trim();
  return {
    ok: true,
    source: { id, kind: form.kind, title, author: author === '' ? null : author },
  };
}

/** The operation that saves a new source. The rest of its fields are filled in on its own page. */
export function newSourceOperation(source: NewSource): Operation {
  return {
    op: 'save_source',
    sourceId: source.id,
    version: {
      kind: source.kind,
      title: source.title,
      author: source.author,
      locator: null,
      assetId: null,
      url: null,
      note: null,
    },
  };
}

/** A passage cites its one source through its version; every other record has a list. */
const citationsOf = (operation: Operation): readonly Citation[] => {
  if ('citations' in operation) {
    return operation.citations;
  }
  if (operation.op === 'create_passage' || operation.op === 'save_passage') {
    const { sourceId } = operation.version;
    return sourceId === null ? [] : [{ sourceId }];
  }
  return [];
};

/**
 * The edit with the new sources it cites written first, in the same edit: one undo takes the
 * sources and their citations away together. A new source that nothing in the edit cites (it was
 * made, then its citation removed) is not written.
 */
export function withNewSources(edit: WorkspaceEdit, fresh: readonly NewSource[]): WorkspaceEdit {
  const cited = new Set(edit.operations.flatMap(citationsOf).map((citation) => citation.sourceId));
  const written = fresh.filter((source) => cited.has(source.id));
  return written.length === 0
    ? edit
    : { ...edit, operations: [...written.map(newSourceOperation), ...edit.operations] };
}

/** The ids of the sources an edit makes. */
export const sourcesWritten = (edit: WorkspaceEdit): string[] =>
  edit.operations.flatMap((operation) =>
    operation.op === 'save_source' ? [operation.sourceId] : [],
  );
