import { fillTemplate, plural } from '@/shared/helpers';
import type { Composition } from '@/shared/model';
import { strings } from '@/shared/strings';

/** "312 people and 1 group": who is in an event, without the one that is shown apart. */
export function compositionText(composition: Composition): string {
  const words = strings.reading.others;
  const parts = [
    composition.people === 0 ? null : plural(composition.people, words.people),
    composition.groups === 0 ? null : plural(composition.groups, words.groups),
  ].filter((part) => part !== null);
  const [people, groups] = parts;
  return groups === undefined
    ? (people ?? '')
    : fillTemplate(words.and, { people: people ?? '', groups });
}
