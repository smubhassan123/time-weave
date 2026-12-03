import { fillTemplate } from '@/shared/helpers';
import type { SourceOption } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.citations;

/** A source that is cited, by its title; a source that is gone from the list says so. */
export interface CitedSource {
  readonly id: string;
  readonly title: string;
}

/** The sources a record cites, in the order they were cited, each with its title. */
export function citedSources(
  ids: readonly string[],
  sources: readonly SourceOption[],
): CitedSource[] {
  const titles = new Map(sources.map((source) => [source.id, source.title]));
  return ids.map((id) => ({ id, title: titles.get(id) ?? text.unlisted }));
}

/** The sources not cited yet: what "+ Cite" can add. */
export function uncitedSources(
  ids: readonly string[],
  sources: readonly SourceOption[],
): SourceOption[] {
  const cited = new Set(ids);
  return sources.filter((source) => !cited.has(source.id));
}

/** A source is cited once: citing it again changes nothing. */
export const withCitation = (ids: readonly string[], id: string): readonly string[] =>
  ids.includes(id) ? ids : [...ids, id];

export const withoutCitation = (ids: readonly string[], id: string): readonly string[] =>
  ids.filter((cited) => cited !== id);

/** "Cited: Al-Ṭabarī, Ibn Hishām", or `null` for a record that cites nothing. */
export function citedLine(ids: readonly string[], sources: readonly SourceOption[]): string | null {
  return ids.length === 0
    ? null
    : fillTemplate(text.cited, {
        titles: citedSources(ids, sources)
          .map((source) => source.title)
          .join(', '),
      });
}
