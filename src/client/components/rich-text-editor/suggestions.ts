import { Extension } from '@tiptap/core';
import type { Editor } from '@tiptap/core';
import { PluginKey } from '@tiptap/pm/state';
import Suggestion, { exitSuggestion } from '@tiptap/suggestion';
import type { SuggestionProps } from '@tiptap/suggestion';

import { matchMentions } from '@/shared/editor';
import type { MentionIndex } from '@/shared/editor';

import { eventLine, personLine, threadColor } from './people';
import type { EventTarget, PersonTarget } from './people';
import type { PickerItem, PickerStore, PickerView } from './picker-store';

/** What the pickers read when they open: the lists, which can grow while the editor is open. */
export interface PickerSources {
  readonly people: () => MentionIndex<PersonTarget>;
  readonly events: () => MentionIndex<EventTarget>;
  /** Adds the name as a new draft person and answers with its id, or `null` when it failed. */
  readonly addPerson: ((name: string) => Promise<string | null>) | null;
}

/** A name longer than this is prose after an `@`, not a name being typed. */
const LONGEST_QUERY = 40;

export interface Range {
  readonly from: number;
  readonly to: number;
}

/**
 * Mentions a person in place of `range`. After a name just typed there is a space so the author
 * goes on typing; text that is already in a sentence keeps the spacing it has.
 */
export function insertMention(
  editor: Editor,
  range: Range,
  entityId: string,
  trailingSpace = true,
): void {
  editor
    .chain()
    .focus()
    .insertContentAt(range, [
      { type: 'entityMention', attrs: { entityId } },
      ...(trailingSpace ? [{ type: 'text', text: ' ' }] : []),
    ])
    .run();
}

/** Links the event's title in place of `range`; the text is the title, the link is the event. */
export function insertEventLink(
  editor: Editor,
  range: Range,
  event: { readonly id: string; readonly title: string },
): void {
  editor
    .chain()
    .focus()
    .insertContentAt(range, [
      {
        type: 'text',
        text: event.title,
        marks: [{ type: 'eventRef', attrs: { eventId: event.id } }],
      },
      { type: 'text', text: ' ' },
    ])
    .run();
}

/** The items of a picker for what is typed: people or events, best match first. */
export function pickerItems(
  kind: 'person' | 'event',
  sources: PickerSources,
  query: string,
  choose: (id: string) => void,
): PickerItem[] {
  if (kind === 'person') {
    return matchMentions(sources.people(), query).map(({ entity }) => ({
      key: entity.id,
      label: entity.displayName,
      line: personLine(entity),
      color: threadColor(entity.id),
      choose: () => {
        choose(entity.id);
      },
    }));
  }
  return matchMentions(sources.events(), query).map(({ event }) => ({
    key: event.id,
    label: event.title,
    line: eventLine(event),
    color: null,
    choose: () => {
      choose(event.id);
    },
  }));
}

/** The view of an open picker. */
export function pickerView(
  kind: 'person' | 'event',
  typed: string,
  items: PickerItem[],
  selected: number,
  anchor: PickerView['anchor'],
  addPerson: (() => void) | null,
  dismiss: () => void,
): PickerView {
  return { kind, typed, items, selected, anchor, addPerson, dismiss };
}

interface Trigger {
  readonly name: string;
  readonly char: string;
  readonly kind: 'person' | 'event';
}

const TRIGGERS: readonly Trigger[] = [
  { name: 'personPicker', char: '@', kind: 'person' },
  { name: 'personPickerBrackets', char: '[[', kind: 'person' },
  { name: 'eventPicker', char: '#', kind: 'event' },
];

function anchorOf(props: SuggestionProps): PickerView['anchor'] {
  const rect = props.clientRect?.();
  return rect === null || rect === undefined
    ? null
    : { top: rect.top, left: rect.left, bottom: rect.bottom };
}

/**
 * The typing triggers of plan 7.9: `@` or `[[` opens the people picker and `#` the event
 * picker. Each reads what is typed after it, shows the matches in `store`, and replaces what
 * was typed with the choice. Esc leaves the typed text as plain text (the suggestion plugin
 * handles it). Enter chooses only when something is offered, so it never gets stuck.
 */
export function pickerTriggers(
  sources: PickerSources,
  store: PickerStore,
  only?: 'person' | 'event',
) {
  return TRIGGERS.filter((trigger) => only === undefined || trigger.kind === only).map((trigger) =>
    Extension.create({
      name: trigger.name,
      addProseMirrorPlugins() {
        const { editor } = this;
        const pluginKey = new PluginKey(trigger.name);
        const dismiss = () => {
          store.close();
          exitSuggestion(editor.view, pluginKey);
          editor.commands.focus();
        };
        const open = (props: SuggestionProps, items: PickerItem[], selected: number) => {
          const typed = `${trigger.char}${props.query}`;
          const add =
            trigger.kind === 'person' && sources.addPerson !== null && props.query.trim() !== ''
              ? () => {
                  store.close();
                  void addAndMention(editor, sources, props.range, props.query.trim());
                }
              : null;
          store.open(
            pickerView(trigger.kind, typed, items, selected, anchorOf(props), add, dismiss),
          );
        };
        return [
          Suggestion<PickerItem, PickerItem>({
            editor,
            pluginKey,
            char: trigger.char,
            allowSpaces: true,
            items: () => [],
            shouldShow: ({ query }) => query.length <= LONGEST_QUERY,
            command: ({ props }) => {
              props.choose();
            },
            render: () => {
              let current: { range: Range; query: string } | null = null;
              const show = (props: SuggestionProps, selected: number) => {
                current = { range: props.range, query: props.query };
                const items = pickerItems(trigger.kind, sources, props.query, (id) => {
                  const range = {
                    from: props.range.from,
                    to: closeBrackets(editor, props.range.to, trigger.char),
                  };
                  if (trigger.kind === 'person') {
                    insertMention(editor, range, id);
                  } else {
                    const event = sources.events().entries.find((entry) => entry.target.id === id)
                      ?.target.event;
                    if (event !== undefined) {
                      insertEventLink(editor, range, event);
                    }
                  }
                  store.close();
                });
                open(props, items, selected);
              };
              return {
                onStart: (props) => {
                  show(props, 0);
                },
                onUpdate: (props) => {
                  // The same name typed on keeps the highlight; a changed name starts again.
                  const kept =
                    current?.query === props.query ? (store.getSnapshot()?.selected ?? 0) : 0;
                  show(props, kept);
                },
                onExit: () => {
                  current = null;
                  store.close();
                },
                onKeyDown: ({ event }) => {
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    store.move(event.key === 'ArrowDown' ? 1 : -1);
                    return true;
                  }
                  if (event.key === 'Enter' || event.key === 'Tab') {
                    return store.chooseSelected();
                  }
                  return false;
                },
              };
            },
          }),
        ];
      },
    }),
  );
}

/** `[[Name]]` typed in full: the closing brackets go with the name when it is chosen. */
function closeBrackets(editor: Editor, to: number, char: string): number {
  if (char !== '[[') {
    return to;
  }
  return editor.state.doc.textBetween(to, Math.min(to + 2, editor.state.doc.content.size)) === ']]'
    ? to + 2
    : to;
}

/** "+ New person": makes the draft, then mentions it in place of what was typed. */
async function addAndMention(
  editor: Editor,
  sources: PickerSources,
  range: Range,
  name: string,
): Promise<void> {
  const id = await sources.addPerson?.(name);
  if (id === null || id === undefined) {
    return;
  }
  // The text may have moved on while the draft was being made: replace it where it still is.
  const size = editor.state.doc.content.size;
  const here = range.to <= size ? editor.state.doc.textBetween(range.from, range.to) : '';
  insertMention(
    editor,
    here.endsWith(name)
      ? range
      : { from: editor.state.selection.from, to: editor.state.selection.from },
    id,
  );
}
