'use client';

import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import type { NodeViewProps } from '@tiptap/react';
import { useContext, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

import { ArabicText } from '@/client/components/arabic-text';
import { passageLabel } from '@/shared/authoring';
import { honorificForms, honorifics } from '@/shared/conventions';
import { formatVideoTime, parseVideoTime } from '@/shared/editor';
import { fillTemplate } from '@/shared/helpers';
import { DRAWING_MEDIA_TYPE, imageClassificationSchema } from '@/shared/model';
import type { ImageClassification } from '@/shared/model';
import { strings } from '@/shared/strings';

import { EditorLookupContext } from './editor-lookup';
import { MediaToolsContext, assetUrl, forbiddingPeople, namesOf } from './media';
import { threadColor } from './people';
import styles from './rich-text-editor.module.css';

const text = strings.richTextEditor.node;
const tools = text.tools;

/** The class of a node's view, with the outline of a selected one. */
const marked = (base: string | undefined, selected: boolean): string | undefined =>
  selected ? [base, styles.chipSelected].join(' ') : base;

/** A mention: the name as a chip with the thread color, as the story reads in the editor. */
function MentionView({ node, selected }: NodeViewProps) {
  const { people } = useContext(EditorLookupContext);
  const entityId = String(node.attrs.entityId);
  const person = people.get(entityId);
  const honorific =
    person?.honorificKey === null || person?.honorificKey === undefined
      ? undefined
      : honorificForms[person.honorificKey];
  return (
    <NodeViewWrapper as="span" className={marked(styles.chip, selected)} data-type="entityMention">
      <span
        aria-hidden="true"
        className={styles.threadMark}
        data-shape={person?.entityType === 'person' ? 'person' : 'group'}
        data-draft={person?.readiness === 'draft' ? '' : undefined}
        style={{ '--mark': threadColor(entityId) } as CSSProperties}
      />
      {person === undefined ? text.unknownPerson : person.displayName}
      {honorific !== undefined && (
        <>
          {' '}
          <ArabicText>{honorific.ligature}</ArabicText>
        </>
      )}
    </NodeViewWrapper>
  );
}

/** An honorific the reader can switch: shown in its Arabic form, named for the author. */
function HonorificView({ node, selected }: NodeViewProps) {
  const key = String(node.attrs.key);
  const known = Object.hasOwn(honorifics, key) ? honorifics[key as keyof typeof honorifics] : null;
  const forms = honorificForms[key];
  return (
    <NodeViewWrapper
      as="span"
      className={marked(styles.honorific, selected)}
      data-type="honorific"
      title={fillTemplate(text.honorificLabel, { name: known?.label ?? text.unknownHonorific })}
    >
      {forms === undefined ? text.unknownHonorific : <ArabicText>{forms.ligature}</ArabicText>}
    </NodeViewWrapper>
  );
}

/** An inline citation marker: the source and where in it. */
function CitationView({ node, selected }: NodeViewProps) {
  const { sources } = useContext(EditorLookupContext);
  const source = sources.get(String(node.attrs.sourceId));
  const locator = typeof node.attrs.locator === 'string' ? node.attrs.locator : null;
  const label = [text.citation, source?.title ?? text.unknownSource, locator]
    .filter((part) => part !== null)
    .join(', ');
  return (
    <NodeViewWrapper
      as="sup"
      className={marked(styles.citation, selected)}
      data-type="citation"
      aria-label={label}
      title={label}
    >
      [{source?.title ?? text.unknownSource}
      {locator === null ? '' : `, ${locator}`}]
    </NodeViewWrapper>
  );
}

/** A blank field is no field: the stored attribute is `null`, never an empty string. */
const orNull = (value: string): string | null => (value.trim() === '' ? null : value);

/** A quotation: the translation, the original in Arabic script, and a reference as text. */
function QuotationView({ node, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const { sources, passages } = useContext(EditorLookupContext);
  const translation = useRef<HTMLTextAreaElement>(null);
  const {
    translation: said,
    original,
    reference,
    passageId,
  } = node.attrs as {
    translation: string;
    original: string | null;
    reference: { text?: string; sourceId?: string } | null;
    passageId: string | null | undefined;
  };
  const from =
    passageId === null || passageId === undefined
      ? undefined
      : passages.passages.find((passage) => passage.id === passageId);
  // The text is a copy of the passage when it was chosen: changing it makes it the author's own.
  const written = (change: Record<string, unknown>) => {
    updateAttributes({ ...change, passageId: null });
  };

  function takeFrom(id: string) {
    const chosen = passages.passages.find((passage) => passage.id === id);
    if (chosen === undefined) {
      updateAttributes({ passageId: null });
      return;
    }
    updateAttributes({
      passageId: chosen.id,
      translation: chosen.translation,
      original: chosen.arabic,
      reference: { text: passageLabel(chosen.reference, passages.collections) },
    });
  }
  const linked = reference?.sourceId === undefined ? undefined : sources.get(reference.sourceId);

  // A quotation just made with `>` waits for its translation.
  useEffect(() => {
    if (said === '') {
      translation.current?.focus();
    }
  }, [said]);

  return (
    <NodeViewWrapper
      as="figure"
      className={marked(styles.quotation, selected)}
      data-type="quotation"
    >
      <span className={styles.quotationHeading}>{text.quotation.heading}</span>
      {passages.passages.length > 0 && (
        <label className={styles.quotationField}>
          <span>{text.quotation.fromPassage}</span>
          <select
            value={from?.id ?? ''}
            onChange={(event) => {
              takeFrom(event.target.value);
            }}
          >
            <option value="">{text.quotation.fromPassageNone}</option>
            {passages.passages.map((passage) => (
              <option key={passage.id} value={passage.id}>
                {passageLabel(passage.reference, passages.collections)}
              </option>
            ))}
          </select>
          <span className={styles.quotationLinked}>
            {from === undefined
              ? text.quotation.fromPassageNote
              : fillTemplate(text.quotation.takenFrom, {
                  reference: passageLabel(from.reference, passages.collections),
                })}
          </span>
        </label>
      )}
      <label className={styles.quotationField}>
        <span>{text.quotation.translation}</span>
        <textarea
          ref={translation}
          rows={2}
          value={said}
          placeholder={text.quotation.translationPlaceholder}
          onChange={(event) => {
            written({ translation: event.target.value });
          }}
        />
      </label>
      <label className={styles.quotationField}>
        <span>{text.quotation.original}</span>
        <textarea
          rows={2}
          dir="rtl"
          lang="ar"
          className={styles.quotationOriginal}
          value={original ?? ''}
          onChange={(event) => {
            written({ original: orNull(event.target.value) });
          }}
        />
      </label>
      <label className={styles.quotationField}>
        <span>{text.quotation.reference}</span>
        {linked === undefined ? (
          <input
            type="text"
            value={reference?.text ?? ''}
            placeholder={text.quotation.referencePlaceholder}
            onKeyDown={(event) => {
              // Enter here must not save the record's form.
              if (event.key === 'Enter') {
                event.preventDefault();
              }
            }}
            onChange={(event) => {
              const next = orNull(event.target.value);
              written({ reference: next === null ? null : { text: next } });
            }}
          />
        ) : (
          <span className={styles.quotationLinked}>{linked.title}</span>
        )}
      </label>
      <button type="button" className={styles.quotationRemove} onClick={deleteNode}>
        {text.quotation.remove}
      </button>
    </NodeViewWrapper>
  );
}

/** An image the story holds: its picture, and the tools that say what it shows. */
function ImageView({ node, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const media = useContext(MediaToolsContext);
  const [broken, setBroken] = useState(false);
  const assetId = String(node.attrs.assetId);
  const caption = typeof node.attrs.caption === 'string' ? node.attrs.caption : '';
  const parsed = imageClassificationSchema.safeParse(node.attrs.classification);
  const classification = parsed.success ? parsed.data : null;
  const width = node.attrs.width === 'full' ? 'full' : 'column';
  const file = media?.files.get(assetId);
  const forbidding = forbiddingPeople(classification, media?.involved ?? []);

  function describe(change: { caption?: string; classification?: ImageClassification | null }) {
    const next = {
      caption: orNull(change.caption ?? caption),
      classification: change.classification === undefined ? classification : change.classification,
    };
    updateAttributes(next);
    media?.describe(assetId, next);
  }

  return (
    <NodeViewWrapper as="figure" className={marked(styles.image, selected)} data-type="image">
      <div className={styles.imageFrame}>
        {broken ? (
          <span className={styles.mediaNote}>{text.imageMissing}</span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- the author's own private file
          <img
            src={assetUrl(assetId)}
            alt={caption === '' ? text.imageNoCaption : fillTemplate(text.imageAlt, { caption })}
            onError={() => {
              setBroken(true);
            }}
          />
        )}
      </div>
      <div className={styles.imageTools} role="group" aria-label={tools.toolbar}>
        <label className={styles.imageField}>
          <span>{tools.classification}</span>
          <select
            value={classification ?? ''}
            onChange={(event) => {
              const chosen = imageClassificationSchema.safeParse(event.target.value);
              describe({ classification: chosen.success ? chosen.data : null });
            }}
          >
            <option value="">{tools.classificationChoose}</option>
            {imageClassificationSchema.options.map((option) => (
              <option key={option} value={option}>
                {strings.imageClassifications[option]}
              </option>
            ))}
          </select>
        </label>
        <label className={[styles.imageField, styles.imageCaption].join(' ')}>
          <span>{tools.caption}</span>
          <input
            type="text"
            value={caption}
            placeholder={tools.captionPlaceholder}
            onKeyDown={(event) => {
              // Enter here must not save the record's form.
              if (event.key === 'Enter') {
                event.preventDefault();
              }
            }}
            onChange={(event) => {
              describe({ caption: event.target.value });
            }}
          />
        </label>
        <div role="group" aria-label={tools.width} className={styles.modes}>
          {(['column', 'full'] as const).map((option) => (
            <button
              key={option}
              type="button"
              className={styles.mode}
              aria-pressed={width === option}
              onClick={() => {
                updateAttributes({ width: option });
              }}
            >
              {tools.widths[option]}
            </button>
          ))}
        </div>
        {file?.mediaType === DRAWING_MEDIA_TYPE && (
          <button
            type="button"
            className={styles.mediaButton}
            onClick={() => {
              media?.editDrawing(assetId, (asset) => {
                updateAttributes({ assetId: asset.id });
              });
            }}
          >
            {tools.editDrawing}
          </button>
        )}
        <button
          type="button"
          className={styles.mediaButton}
          title={tools.removeNote}
          onClick={deleteNode}
        >
          {tools.remove}
        </button>
      </div>
      {caption.trim() === '' && <p className={styles.imageWarning}>{tools.needsCaption}</p>}
      {classification === null && (
        <p className={styles.imageWarning}>{tools.needsClassification}</p>
      )}
      {forbidding.length > 0 && (
        <p role="alert" className={styles.imageWarning}>
          {fillTemplate(tools.policy, { names: namesOf(forbidding) })}
        </p>
      )}
    </NodeViewWrapper>
  );
}

/** A time field of a video block: it commits on leaving the field, and says what is wrong. */
function VideoTime({
  label,
  seconds,
  blankMeans,
  onCommit,
}: {
  readonly label: string;
  readonly seconds: number | null;
  readonly blankMeans?: string;
  readonly onCommit: (text: string) => string | null;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <label className={styles.videoField}>
      <span>{label}</span>
      <input
        // The text starts from the stored time again when the time changes under it (undo).
        key={seconds ?? 'none'}
        type="text"
        inputMode="numeric"
        defaultValue={seconds === null ? '' : formatVideoTime(seconds)}
        placeholder={blankMeans ?? text.videoTimeHint}
        aria-invalid={problem !== null}
        onKeyDown={(event) => {
          // Enter here must not save the record's form.
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        onBlur={(event) => {
          const issue = onCommit(event.target.value);
          setProblem(issue);
          if (issue !== null) {
            event.target.value = seconds === null ? '' : formatVideoTime(seconds);
          }
        }}
      />
      {problem !== null && (
        <span role="alert" className={styles.imageWarning}>
          {problem}
        </span>
      )}
    </label>
  );
}

/** A video the story holds: where it plays from and to, which the author can change. */
function VideoView({ node, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const start = Number(node.attrs.start);
  const end = node.attrs.end === null ? null : Number(node.attrs.end);
  return (
    <NodeViewWrapper as="figure" className={marked(styles.media, selected)} data-type="video">
      <strong>{text.video}</strong>
      <span className={styles.mediaNote}>{String(node.attrs.videoId)}</span>
      <div className={styles.imageTools}>
        <VideoTime
          label={text.videoStart}
          seconds={start}
          onCommit={(value) => {
            const time = parseVideoTime(value);
            if (time === null) {
              return text.videoTimeInvalid;
            }
            if (end !== null && time >= end) {
              return text.videoEndInvalid;
            }
            updateAttributes({ start: time });
            return null;
          }}
        />
        <VideoTime
          label={text.videoEnd}
          seconds={end}
          blankMeans={text.videoEndNone}
          onCommit={(value) => {
            if (value.trim() === '') {
              updateAttributes({ end: null });
              return null;
            }
            const time = parseVideoTime(value);
            if (time === null) {
              return text.videoTimeInvalid;
            }
            if (time <= start) {
              return text.videoEndInvalid;
            }
            updateAttributes({ end: time });
            return null;
          }}
        />
        <button type="button" className={styles.mediaButton} onClick={deleteNode}>
          {text.videoRemove}
        </button>
      </div>
    </NodeViewWrapper>
  );
}

/** Every node that is more than text, and the view that shows it in the editor. */
export const NODE_VIEWS = {
  entityMention: ReactNodeViewRenderer(MentionView),
  honorific: ReactNodeViewRenderer(HonorificView),
  citation: ReactNodeViewRenderer(CitationView),
  quotation: ReactNodeViewRenderer(QuotationView),
  image: ReactNodeViewRenderer(ImageView),
  video: ReactNodeViewRenderer(VideoView),
} as const;
