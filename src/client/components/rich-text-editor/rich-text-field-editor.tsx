'use client';

import type { JSONContent } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useMemo, useRef, useState } from 'react';

import {
  createMentionIndex,
  fieldOfEditorDoc,
  isLongField,
  parseYouTubeLink,
} from '@/shared/editor';
import type { RichTextField, RichTextValue, TextRange } from '@/shared/editor';
import { fillTemplate } from '@/shared/helpers';
import type { EventListItem, SimilarEntityCandidate, SourceOption } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DrawingTool } from './drawing-tool';
import { editorExtensions } from './editor-extensions';
import { EditorLookupContext, NO_PASSAGES } from './editor-lookup';
import type { PassagesOffered } from './editor-lookup';
import { EditorNotices } from './editor-notices';
import { createLatest } from './latest';
import { browserStore, clearLocalCopy, readLocalCopy } from './local-copy';
import type { WorkingCopyTarget } from './local-copy';
import { MediaToolsContext } from './media';
import type { EditorMedia, MediaTools as MediaToolsValue } from './media';
import { eventTargetOf, personTargetOf } from './people';
import { PickerPanel } from './picker-panel';
import { createPickerStore } from './picker-store';
import styles from './rich-text-editor.module.css';
import { RichTextPreview } from './rich-text-preview';
import { countParts, countsOf } from './text-summary';
import { Toolbar } from './toolbar';
import { isImageFile, useMediaTools } from './use-media-tools';
import type { MediaTools } from './use-media-tools';
import { useWorkingCopy } from './use-working-copy';

const text = strings.richTextEditor;

const EMPTY_DOC: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export interface RichTextFieldEditorProps<F extends RichTextField> {
  readonly field: F;
  /** The name of the field, for assistive technology and the full-screen bar. */
  readonly label: string;
  /** The text the editor starts with. */
  readonly value: RichTextValue<F> | null;
  /** The text of the last saved version: what "unsaved" is measured against. */
  readonly saved: RichTextValue<F> | null;
  /** Every change of the text that can be saved; `null` when the field was cleared. */
  readonly onChange: (value: RichTextValue<F> | null) => void;
  /** Says why the text cannot be saved right now, or `null` when it can. */
  readonly onProblem?: (message: string | null) => void;
  /** The text the author has selected, or `null` when none is; for what acts on a selection. */
  readonly onSelectionChange?: (range: TextRange | null) => void;
  /** Everyone and everything the text can point at. */
  readonly people: readonly SimilarEntityCandidate[];
  readonly events: readonly EventListItem[];
  readonly sources: readonly SourceOption[];
  /** The passages a quotation can be taken from; left out where the field offers none. */
  readonly passages?: PassagesOffered;
  /** Adds a new person and answers with their id, or `null`; absent where it is not offered. */
  readonly addPerson: ((name: string) => Promise<string | null>) | null;
  /** Where the working copy is kept; `null` where the record does not exist yet. */
  readonly workingCopy: WorkingCopyTarget | null;
  /** True when `value` is a working copy from an earlier visit, not the saved version. */
  readonly restored: boolean;
  /** The bar of the full-screen view on a phone: the record and its state. */
  readonly fullScreenContext: { readonly back: string; readonly subtitle: string };
  /** What the story needs of the record's media; absent for a field that takes none. */
  readonly media?: EditorMedia;
}

/**
 * The rich-text editor of any field (plan 7.9, W6t section 4, M8t): the toolbar, the writing
 * surface, the pickers, the preview, and the status line. One component for the story, the
 * narratives, and the path notes; the field decides what it offers. It keeps a working copy
 * while the author writes and reports each text that can be saved; writing a version belongs to
 * the form it sits in.
 */
export function RichTextFieldEditor<F extends RichTextField>(props: RichTextFieldEditorProps<F>) {
  const { field, label, value, saved, people, events, sources, workingCopy, restored } = props;
  const passages = props.passages ?? NO_PASSAGES;
  const [problem, setProblem] = useState<string | null>(null);
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [fullScreen, setFullScreen] = useState(false);
  const [restoredFromBrowser, setRestoredFromBrowser] = useState(false);
  const keep = useWorkingCopy(workingCopy);
  // The text last reported to the form: a `value` that is not it came from outside.
  const reported = useRef(value);

  const peopleIndex = useMemo(() => createMentionIndex(people.map(personTargetOf)), [people]);
  const eventIndex = useMemo(() => createMentionIndex(events.map(eventTargetOf)), [events]);
  const lookup = useMemo(
    () => ({
      people: new Map(people.map((entity) => [entity.id, entity])),
      sources: new Map(sources.map((source) => [source.id, source])),
      passages,
    }),
    [people, sources, passages],
  );
  const world = useMemo(() => ({ people, events, sources }), [people, events, sources]);

  // The editor is made once; what it reads (the names, the callbacks) is read as it is then.
  const [latest] = useState(() => createLatest({ peopleIndex, eventIndex, lookup, props }));
  useEffect(() => {
    latest.set({ peopleIndex, eventIndex, lookup, props });
  });
  const [store] = useState(createPickerStore);
  const [extensions] = useState(() =>
    editorExtensions(field, {
      people: () => latest.get().peopleIndex,
      honorificOf: (id) => latest.get().lookup.people.get(id)?.honorificKey ?? null,
      store,
      sources: {
        people: () => latest.get().peopleIndex,
        events: () => latest.get().eventIndex,
        addPerson:
          props.addPerson === null
            ? null
            : (name) => latest.get().props.addPerson?.(name) ?? Promise.resolve(null),
      },
    }),
  );

  // The media tools are made after the editor, which is made once and reads them as they are then.
  const [toolsLatest] = useState(() => createLatest<MediaTools | null>(null));
  const [keeper] = useState(() => createLatest(keep));
  useEffect(() => {
    keeper.set(keep);
  });

  const editor = useEditor({
    extensions,
    content: (value?.doc as JSONContent | undefined) ?? EMPTY_DOC,
    immediatelyRender: false,
    editorProps: {
      attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': label },
      // Image files dropped or pasted are uploaded; a pasted YouTube link becomes a video.
      handleDrop: (_view, event) => {
        const tools = toolsLatest.get();
        const files = [...(event.dataTransfer?.files ?? [])].filter(isImageFile);
        if (tools === null || files.length === 0) {
          return false;
        }
        event.preventDefault();
        tools.addImages(files);
        return true;
      },
      handlePaste: (_view, event) => {
        const tools = toolsLatest.get();
        if (tools === null) {
          return false;
        }
        const files = [...(event.clipboardData?.files ?? [])].filter(isImageFile);
        const video = parseYouTubeLink(event.clipboardData?.getData('text/plain') ?? '');
        if (files.length > 0) {
          event.preventDefault();
          tools.addImages(files);
        } else if (video !== null) {
          event.preventDefault();
          tools.addVideo(video);
        } else {
          return false;
        }
        return true;
      },
    },
    // The browser's copy, when it is newer than what the server kept (a lost connection).
    onCreate: ({ editor: created }) => {
      const { props: now } = latest.get();
      if (now.workingCopy === null) {
        return;
      }
      const local = readLocalCopy(browserStore(), now.workingCopy, field);
      if (local === null) {
        return;
      }
      if (same(local.value, now.saved)) {
        clearLocalCopy(browserStore(), now.workingCopy);
      } else if (!local.synced && !same(local.value, now.value)) {
        created.commands.setContent(local.value.doc as JSONContent, { emitUpdate: true });
        setRestoredFromBrowser(true);
      }
    },
    onSelectionUpdate: ({ editor: current }) => {
      const { from, to } = current.state.selection;
      latest.get().props.onSelectionChange?.(from === to ? null : { from, to });
    },
    onUpdate: ({ editor: current }) => {
      const { props: now } = latest.get();
      const result = fieldOfEditorDoc(field, current.getJSON());
      if (result === null) {
        setProblem(null);
        now.onProblem?.(null);
        reported.current = null;
        now.onChange(null);
      } else if (result.ok) {
        setProblem(null);
        now.onProblem?.(null);
        reported.current = result.value;
        now.onChange(result.value);
        keeper.get().change(result.value);
      } else {
        const message = result.issues[0]?.message ?? '';
        setProblem(message);
        now.onProblem?.(message);
      }
    },
  });

  const story = isLongField(field);
  const tools = useMediaTools(editor, story ? props.media : undefined);
  useEffect(() => {
    toolsLatest.set(story && props.media !== undefined ? tools : null);
  });
  const { media } = props;
  const mediaValue = useMemo<MediaToolsValue | null>(
    () =>
      story && media !== undefined
        ? {
            files: media.files,
            involved: media.involved,
            describe: (assetId, description) => media.onDescribe?.(assetId, description),
            editDrawing: tools.editDrawing,
          }
        : null,
    // The tools are made again with every render; what they do for a block does not change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [story, media],
  );

  // A version was written with this text: the working copy has done its work.
  const { discard } = keep;
  useEffect(() => {
    if (saved !== null && same(saved, value)) {
      discard();
    }
  }, [saved, value, discard]);

  // The form put another text in, as "Discard unsaved edits" does by going back to what was
  // saved: the editor shows it, and the working copy of the text thrown away goes with it.
  const { drop } = keep;
  useEffect(() => {
    if (editor === null || same(value, reported.current)) {
      return;
    }
    reported.current = value;
    editor.commands.setContent((value?.doc as JSONContent | undefined) ?? EMPTY_DOC, {
      emitUpdate: false,
    });
    setProblem(null);
    latest.get().props.onProblem?.(null);
    if (saved !== null && same(saved, value) && workingCopy !== null) {
      drop();
    }
  }, [editor, value, saved, workingCopy, drop, latest]);

  const dirty = !same(value, saved);
  const counts = useMemo(
    () => (value === null ? null : countParts(countsOf(value.doc, people))),
    [value, people],
  );

  const kept =
    keep.state === 'keeping'
      ? text.status.keeping
      : keep.state === 'kept'
        ? text.status.kept
        : keep.state === 'failed'
          ? text.status.failed
          : null;
  const saveState = !dirty
    ? text.status.saved
    : (kept ?? (workingCopy === null ? text.status.afterSave : text.status.unsaved));

  const wrapper = fullScreen ? styles.fullScreen : styles.field;

  return (
    <div className={wrapper}>
      {fullScreen && (
        <div className={styles.fullScreenBar}>
          <button
            type="button"
            className={styles.barButton}
            onClick={() => {
              setFullScreen(false);
            }}
          >
            {props.fullScreenContext.back}
          </button>
          <span className={styles.barTitle}>
            {label}
            <span className={styles.barSubtitle}>{props.fullScreenContext.subtitle}</span>
          </span>
          <button
            type="button"
            className={styles.barButtonEnd}
            onClick={() => {
              setFullScreen(false);
            }}
          >
            {text.fullScreen.done}
          </button>
        </div>
      )}
      <div className={styles.header}>
        <div className={styles.modes} role="group" aria-label={text.modes.label}>
          <button
            type="button"
            className={styles.mode}
            aria-pressed={mode === 'edit'}
            onClick={() => {
              setMode('edit');
            }}
          >
            {text.modes.edit}
          </button>
          <button
            type="button"
            className={styles.mode}
            aria-pressed={mode === 'preview'}
            onClick={() => {
              setMode('preview');
            }}
          >
            {text.modes.preview}
          </button>
        </div>
        {story && !fullScreen && (
          <button
            type="button"
            className={styles.openFullScreen}
            onClick={() => {
              setFullScreen(true);
            }}
          >
            {text.fullScreen.open}
          </button>
        )}
      </div>

      <EditorLookupContext.Provider value={lookup}>
        <MediaToolsContext.Provider value={mediaValue}>
          <div className={styles.fullScreenBody} hidden={mode !== 'edit'}>
            <div className={styles.frame}>
              {editor !== null && (
                <Toolbar
                  editor={editor}
                  field={field}
                  events={eventIndex}
                  sources={sources}
                  {...(story && props.media !== undefined ? { media: tools } : {})}
                />
              )}
              {(tools.uploads.length > 0 || tools.failures.length > 0) && (
                <div className={styles.uploads}>
                  {tools.uploads.map((upload) => (
                    <div key={upload.key} role="status" className={styles.upload}>
                      {fillTemplate(text.media.uploading, { name: upload.name })}
                    </div>
                  ))}
                  {tools.failures.length > 0 && (
                    <div role="alert">
                      {tools.failures.map((message, index) => (
                        <p key={index} className={styles.problem}>
                          {message}
                        </p>
                      ))}
                      <button
                        type="button"
                        className={styles.mediaButton}
                        onClick={tools.dismissFailures}
                      >
                        {text.media.dismiss}
                      </button>
                    </div>
                  )}
                </div>
              )}
              <div
                className={story ? styles.surface : [styles.surface, styles.surfaceSmall].join(' ')}
              >
                <EditorContent editor={editor} />
              </div>
              <PickerPanel store={store} />
              {editor !== null && <EditorNotices editor={editor} people={lookup.people} />}
              <div className={styles.statusLine}>
                <span role="status">
                  {saveState}
                  {restored || restoredFromBrowser ? ` · ${text.status.restored}` : ''}
                </span>
                {counts?.map((part) => (
                  <span key={part}>{part}</span>
                ))}
                {problem !== null && (
                  <p role="alert" className={styles.problem}>
                    {fillTemplate(text.invalid, { message: problem })}
                  </p>
                )}
              </div>
            </div>
          </div>
          {tools.drawing !== null && (
            <DrawingTool
              initial={tools.drawing.initial}
              onCancel={tools.closeDrawing}
              onSaved={(asset) => {
                tools.drawing?.onSaved(asset);
                tools.closeDrawing();
              }}
            />
          )}
        </MediaToolsContext.Provider>
      </EditorLookupContext.Provider>
      {mode === 'preview' && <RichTextPreview value={value} world={world} />}
      <div className={styles.hints}>
        <span>{text.hints.mention}</span>
        {story && <span>{text.hints.shortcuts}</span>}
        <span>{text.hints.honorifics}</span>
      </div>
    </div>
  );
}
