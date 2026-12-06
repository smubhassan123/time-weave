'use client';

import { useEditorState } from '@tiptap/react';
import type { Editor } from '@tiptap/react';
import { useState } from 'react';
import type { MouseEvent } from 'react';

import { isLongField } from '@/shared/editor';
import type { MentionIndex, RichTextField } from '@/shared/editor';
import type { SourceOption } from '@/shared/model';
import { strings } from '@/shared/strings';

import { insertBlock } from './insert-block';
import { MediaMenu, VideoLinkPanel } from './media-menu';
import { CitePanel, EventLinkPanel } from './panels';
import type { EventTarget } from './people';
import styles from './rich-text-editor.module.css';
import type { MediaTools } from './use-media-tools';

const text = strings.richTextEditor.toolbar;

type TextStyle = 'paragraph' | 'heading' | 'subheading';

/** What the toolbar shows of the editor: which tools are on, and what can be undone. */
function stateOf(editor: Editor) {
  const level: unknown = editor.getAttributes('heading').level;
  const style: TextStyle = editor.isActive('heading')
    ? level === 3
      ? 'subheading'
      : 'heading'
    : 'paragraph';
  return {
    bold: editor.isActive('bold'),
    italic: editor.isActive('italic'),
    bulletList: editor.isActive('bulletList'),
    orderedList: editor.isActive('orderedList'),
    style,
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo(),
    hasSelection:
      !editor.state.selection.empty &&
      editor.state.selection.$from.sameParent(editor.state.selection.$to),
  };
}

/** A button of the toolbar: it never takes the caret from the text. */
function Tool({
  label,
  shortLabel,
  pressed,
  disabled,
  className,
  onClick,
}: {
  readonly label: string;
  readonly shortLabel: string;
  readonly pressed?: boolean;
  readonly disabled?: boolean;
  readonly className?: string | undefined;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={className ?? styles.tool}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onMouseDown={(event: MouseEvent) => {
        event.preventDefault();
      }}
      onClick={onClick}
    >
      {shortLabel}
    </button>
  );
}

/** Types the trigger of a picker at the caret, where the picker's own typing trigger finds it. */
function typeTrigger(editor: Editor, trigger: string): void {
  const { $from } = editor.state.selection;
  const before = $from.parent.textBetween(Math.max(0, $from.parentOffset - 1), $from.parentOffset);
  editor
    .chain()
    .focus()
    .insertContent(before === '' || /\s/u.test(before) ? trigger : ` ${trigger}`)
    .run();
}

/** A quotation goes after the block the caret is in, or in place of an empty paragraph. */
function insertQuotation(editor: Editor): void {
  insertBlock(editor, {
    type: 'quotation',
    attrs: { translation: '', original: null, reference: null },
  });
}

const STYLES: readonly TextStyle[] = ['paragraph', 'heading', 'subheading'];

function applyStyle(editor: Editor, style: TextStyle): void {
  const chain = editor.chain().focus();
  if (style === 'paragraph') {
    chain.setNode('paragraph').run();
  } else {
    chain.setNode('heading', { level: style === 'heading' ? 2 : 3 }).run();
  }
}

/**
 * The editor's toolbar (W6t section 4): the story has the full set, a narrative only bold,
 * italic, and the two pickers. It is one component for every field, driven by what the field
 * offers. On a phone it is docked at the bottom with larger targets (the stylesheet).
 */
export function Toolbar({
  editor,
  field,
  events,
  sources,
  media,
}: {
  readonly editor: Editor;
  readonly field: RichTextField;
  readonly events: MentionIndex<EventTarget>;
  readonly sources: readonly SourceOption[];
  /** Present where the field takes media: the story of a record. */
  readonly media?: Pick<MediaTools, 'addImages' | 'addVideo' | 'newDrawing'>;
}) {
  const [panel, setPanel] = useState<'event' | 'cite' | 'video' | null>(null);
  const state = useEditorState({ editor, selector: ({ editor: current }) => stateOf(current) });
  const story = isLongField(field);
  const close = () => {
    setPanel(null);
    editor.commands.focus();
  };

  return (
    <>
      <div
        role="toolbar"
        aria-label={text[field]}
        className={story ? styles.toolbar : styles.toolbarSmall}
      >
        {story && (
          <>
            <select
              className={styles.textStyle}
              aria-label={text.textStyle}
              value={state.style}
              onChange={(event) => {
                const chosen = STYLES.find((style) => style === event.target.value);
                if (chosen !== undefined) {
                  applyStyle(editor, chosen);
                }
              }}
            >
              {STYLES.map((style) => (
                <option key={style} value={style}>
                  {text.styles[style]}
                </option>
              ))}
            </select>
            <span className={styles.divider} aria-hidden="true" />
          </>
        )}
        <Tool
          className={styles.toolBold}
          label={text.bold}
          shortLabel="B"
          pressed={state.bold}
          onClick={() => editor.chain().focus().toggleMark('bold').run()}
        />
        <Tool
          className={styles.toolItalic}
          label={text.italic}
          shortLabel="I"
          pressed={state.italic}
          onClick={() => editor.chain().focus().toggleMark('italic').run()}
        />
        {story && (
          <>
            <Tool
              label={text.bulletList}
              shortLabel="•"
              pressed={state.bulletList}
              onClick={() => editor.chain().focus().toggleList('bulletList', 'listItem').run()}
            />
            <Tool
              label={text.orderedList}
              shortLabel="1."
              pressed={state.orderedList}
              onClick={() => editor.chain().focus().toggleList('orderedList', 'listItem').run()}
            />
          </>
        )}
        <span className={styles.divider} aria-hidden="true" />
        <Tool
          label={text.personLabel}
          shortLabel={text.person}
          onClick={() => {
            setPanel(null);
            typeTrigger(editor, '@');
          }}
        />
        <Tool
          label={text.eventLabel}
          shortLabel={text.event}
          pressed={panel === 'event'}
          onClick={() => {
            // Words selected: link them to an event. Otherwise `#` starts the event picker.
            if (state.hasSelection) {
              setPanel(panel === 'event' ? null : 'event');
            } else {
              setPanel(null);
              typeTrigger(editor, '#');
            }
          }}
        />
        {story && (
          <>
            <Tool
              label={text.quotationLabel}
              shortLabel={text.quotation}
              onClick={() => {
                setPanel(null);
                insertQuotation(editor);
              }}
            />
            <Tool
              label={text.citeLabel}
              shortLabel={text.cite}
              pressed={panel === 'cite'}
              onClick={() => {
                setPanel(panel === 'cite' ? null : 'cite');
              }}
            />
            {media !== undefined && (
              <MediaMenu
                onFiles={media.addImages}
                onDraw={() => {
                  setPanel(null);
                  media.newDrawing();
                }}
                onVideo={() => {
                  setPanel('video');
                }}
              />
            )}
            <span className={styles.spacer} />
            <Tool
              label={text.undo}
              shortLabel="↶"
              disabled={!state.canUndo}
              onClick={() => editor.chain().focus().undo().run()}
            />
            <Tool
              label={text.redo}
              shortLabel="↷"
              disabled={!state.canRedo}
              onClick={() => editor.chain().focus().redo().run()}
            />
          </>
        )}
        {!story && <span className={styles.toolbarNote}>{text.fewerTools}</span>}
      </div>
      {panel === 'event' && (
        <EventLinkPanel
          events={events}
          onClose={close}
          onChoose={(eventId) => {
            editor.chain().focus().setMark('eventRef', { eventId }).run();
            setPanel(null);
          }}
        />
      )}
      {panel === 'video' && media !== undefined && (
        <VideoLinkPanel
          onClose={close}
          onAdd={(span) => {
            media.addVideo(span);
            setPanel(null);
          }}
        />
      )}
      {panel === 'cite' && (
        <CitePanel
          sources={sources}
          onClose={close}
          onCite={(sourceId, locator) => {
            editor
              .chain()
              .focus()
              .insertContent({ type: 'citation', attrs: { sourceId, locator } })
              .run();
            setPanel(null);
          }}
        />
      )}
    </>
  );
}
