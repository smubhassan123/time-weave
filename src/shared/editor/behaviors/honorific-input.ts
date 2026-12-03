import { Extension, InputRule } from '@tiptap/core';

import { arabicRuns } from '../arabic-runs';

/** The three forms of each honorific, by key: `honorificForms` of the conventions. */
export type HonorificTable = Readonly<
  Record<string, { ligature: string; english: string; abbreviation: string }>
>;

export interface HonorificInputOptions {
  readonly honorifics: HonorificTable;
  /** The honorific key of an entity, or `null` when it has none (a mention then carries it). */
  readonly honorificOf: (entityId: string) => string | null;
}

interface FormText {
  readonly key: string;
  /** In lower case: Latin forms match whatever the case typed. */
  readonly text: string;
}

/** Every form of every honorific, longest first so "peace and blessings…" wins over a shorter end. */
function formTexts(honorifics: HonorificTable): FormText[] {
  return Object.entries(honorifics)
    .flatMap(([key, forms]) =>
      [forms.ligature, forms.english, forms.abbreviation].map((text) => ({
        key,
        text: text.toLowerCase(),
      })),
    )
    .sort((a, b) => b.text.length - a.text.length);
}

/**
 * Typing an honorific's text (ﷺ, "(pbuh)", "peace be upon him") after a name (plan 7.9):
 * - right after a mention of an entity that has an honorific key, it is absorbed: the mention
 *   already carries it, so it is not doubled;
 * - after anything else it becomes an `honorific` node, which readers can show in the form of
 *   their choice.
 * Backspace straight after the change undoes it and leaves the text as typed, which readers'
 * display settings then cannot change. Latin forms must start a word; an Arabic form may follow
 * a name directly.
 */
export function honorificInput(options: HonorificInputOptions) {
  const forms = formTexts(options.honorifics);
  return Extension.create({
    name: 'honorificInput',

    addInputRules() {
      return [
        new InputRule({
          find: (typed) => {
            const lower = typed.toLowerCase();
            if (lower.length !== typed.length) {
              return null;
            }
            for (const form of forms) {
              if (!lower.endsWith(form.text)) {
                continue;
              }
              const start = typed.length - form.text.length;
              const before = typed[start - 1];
              const isArabic = arabicRuns(form.text).length > 0;
              if (!isArabic && before !== undefined && !/[\s\ufffc]/u.test(before)) {
                continue;
              }
              let from = start;
              while (from > 0 && /\s/u.test(typed[from - 1] ?? '')) {
                from -= 1;
              }
              return { index: from, text: typed.slice(from), data: { key: form.key } };
            }
            return null;
          },
          handler: ({ state, range, match }) => {
            const key = (match as unknown as { data?: { key?: string } }).data?.key;
            const type = state.schema.nodes.honorific;
            if (key === undefined || type === undefined) {
              return null;
            }
            const before = state.doc.resolve(range.from).nodeBefore;
            const mentioned =
              before?.type.name === 'entityMention'
                ? options.honorificOf(String(before.attrs.entityId))
                : null;
            const absorbed = mentioned !== null || before?.type.name === 'honorific';
            state.tr.delete(range.from, range.to);
            if (!absorbed) {
              state.tr.insert(range.from, type.create({ key }));
            }
            return undefined;
          },
        }),
      ];
    },
  });
}
