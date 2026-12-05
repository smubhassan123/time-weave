'use client';

import { useRef, useState } from 'react';
import type { DragEvent } from 'react';

import { authorApi } from '@/client/api/author-api';
import { uploadFile } from '@/client/api/upload-file';
import { DrawingTool } from '@/client/components/rich-text-editor/drawing-tool';
import { assetUrl, forbiddingPeople, namesOf } from '@/client/components/rich-text-editor/media';
import type { MediaInsert, MediaPerson } from '@/client/components/rich-text-editor/media';
import { parseYouTubeLink } from '@/shared/editor';
import { fillTemplate } from '@/shared/helpers';
import { DRAWING_MEDIA_TYPE, imageClassificationSchema, isImageMediaType } from '@/shared/model';
import type { AssetSummary, Drawing, EventAsset } from '@/shared/model';
import { strings } from '@/shared/strings';

import { describeFile, detachFile } from './event-media';
import controls from './form-controls.module.css';
import styles from './media-section.module.css';

const text = strings.author.event.editor.media;
const sectionTitle = strings.author.event.editor.sections.media;

/** The file name the list shows: what the author uploaded, or what a drawing is called. */
const nameOf = (file: AssetSummary | undefined): string => file?.filename ?? text.unnamed;

/**
 * "Media and drawings" (W6t section 5): where files are added to the event, and the list of
 * what is attached, with where each appears. Files are attached when the event is saved; one
 * that is not in the story still belongs to the event, and removing an image from the story
 * never removes its file from this list. PDFs are attached for readers to open, not embedded.
 */
export function EventMediaSection({
  assets,
  files,
  inStory,
  involved,
  insert,
  onAssetsChange,
  onFile,
}: {
  readonly assets: readonly EventAsset[];
  readonly files: ReadonlyMap<string, AssetSummary>;
  /** The files the story holds as image blocks. */
  readonly inStory: ReadonlySet<string>;
  /** The entities an image of this event goes with: its participants. */
  readonly involved: readonly MediaPerson[];
  /** How the story takes media in at the cursor, once its editor is ready. */
  readonly insert: () => MediaInsert | null;
  readonly onAssetsChange: (assets: EventAsset[]) => void;
  /** A file was uploaded or drawn: attach it. `like` is the file a drawing was edited from. */
  readonly onFile: (file: AssetSummary, like?: string) => void;
}) {
  const chooser = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<readonly string[]>([]);
  const [failures, setFailures] = useState<readonly string[]>([]);
  const [drawing, setDrawing] = useState<{
    readonly initial: Drawing | null;
    readonly like: string | undefined;
  } | null>(null);
  const [link, setLink] = useState('');
  const [linkProblem, setLinkProblem] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  async function addFile(file: File) {
    setUploading((current) => [...current, file.name]);
    const result = await uploadFile(file);
    setUploading((current) => current.filter((name) => name !== file.name));
    if (result.ok) {
      onFile(result.data);
    } else {
      setFailures((current) => [
        ...current,
        fillTemplate(strings.richTextEditor.media.uploadFailed, {
          name: file.name,
          message: result.error.message,
        }),
      ]);
    }
  }

  const addFiles = (list: Iterable<File>) => {
    for (const file of list) {
      void addFile(file);
    }
  };

  async function editDrawing(assetId: string) {
    const result = await authorApi.readDrawing(assetId);
    if (result.ok) {
      setDrawing({ initial: result.data.drawing, like: assetId });
    } else {
      setFailures((current) => [
        ...current,
        fillTemplate(strings.richTextEditor.drawing.loadFailed, { message: result.error.message }),
      ]);
    }
  }

  function addVideo() {
    const span = parseYouTubeLink(link);
    const into = insert();
    if (span === null) {
      setLinkProblem(strings.richTextEditor.media.videoNotLink);
    } else if (into === null) {
      setLinkProblem(text.insertNeedsStory);
    } else {
      into.video(span);
      setLink('');
      setLinkProblem(null);
    }
  }

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    addFiles([...event.dataTransfer.files]);
  };

  return (
    <section aria-labelledby="media-title" className={controls.card}>
      <h2 id="media-title" className={controls.sectionTitle}>
        {sectionTitle}
      </h2>
      <div className={styles.adders}>
        <button
          type="button"
          className={over ? styles.dropOver : styles.drop}
          onClick={() => chooser.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => {
            setOver(false);
          }}
          onDrop={drop}
        >
          <span className={styles.dropTitle}>{text.drop}</span>
          <span className={styles.dropNote}>{text.dropOr}</span>
        </button>
        <input
          ref={chooser}
          type="file"
          hidden
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
          aria-label={text.fileLabel}
          onChange={(event) => {
            addFiles([...(event.target.files ?? [])]);
            event.target.value = '';
          }}
        />
        <button
          type="button"
          className={styles.draw}
          onClick={() => {
            setDrawing({ initial: null, like: undefined });
          }}
        >
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
            <path
              d="M3 19 C 6 12, 9 16, 12 9 S 18 6, 19 3"
              stroke="currentColor"
              strokeWidth="1.6"
              fill="none"
              strokeLinecap="round"
            />
          </svg>
          {text.draw}
        </button>
      </div>

      <div className={styles.linkRow}>
        <label className={controls.field}>
          {text.videoLabel}
          <input
            type="url"
            className={controls.input}
            value={link}
            aria-invalid={linkProblem !== null}
            placeholder={strings.richTextEditor.media.videoLinkPlaceholder}
            onChange={(event) => {
              setLink(event.target.value);
              setLinkProblem(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addVideo();
              }
            }}
          />
        </label>
        <button type="button" className={controls.pillButton} onClick={addVideo}>
          {text.videoAdd}
        </button>
      </div>
      <span className={controls.note}>{text.videoNote}</span>
      {linkProblem !== null && (
        <p role="alert" className={controls.error}>
          {linkProblem}
        </p>
      )}

      {uploading.map((name, index) => (
        <p key={`${name}-${String(index)}`} role="status" className={styles.uploading}>
          {fillTemplate(text.uploading, { name })}
        </p>
      ))}
      {failures.length > 0 && (
        <div role="alert">
          {failures.map((message, index) => (
            <p key={index} className={controls.error}>
              {message}
            </p>
          ))}
          <button
            type="button"
            className={controls.pillButton}
            onClick={() => {
              setFailures([]);
            }}
          >
            {text.dismiss}
          </button>
        </div>
      )}

      <ul className={styles.list} aria-label={text.list}>
        {assets.length === 0 && <li className={controls.note}>{text.empty}</li>}
        {assets.map((asset) => {
          const file = files.get(asset.assetId);
          const picture = file !== undefined && isImageMediaType(file.mediaType);
          const name = nameOf(file);
          const drawn = file?.mediaType === DRAWING_MEDIA_TYPE;
          const forbidding = forbiddingPeople(asset.classification, involved);
          const state = [
            drawn ? text.drawn : picture ? null : text.document,
            picture ? (inStory.has(asset.assetId) ? text.inStory : text.notInStory) : null,
            picture && asset.caption === null ? text.captionNeeded : null,
            picture && asset.classification === null ? text.classificationNeeded : null,
          ].filter((part) => part !== null);
          return (
            <li key={asset.assetId} className={styles.row}>
              <div className={styles.thumb}>
                {picture ? (
                  // eslint-disable-next-line @next/next/no-img-element -- the author's own private file
                  <img src={assetUrl(asset.assetId)} alt="" />
                ) : (
                  <span aria-hidden="true">{text.noPreview}</span>
                )}
              </div>
              <div className={styles.what}>
                <span className={styles.name}>{name}</span>
                <span className={controls.note}>{state.join(' · ')}</span>
                {!picture && <span className={controls.note}>{text.pdfNote}</span>}
              </div>
              {picture && (
                <>
                  <select
                    className={controls.select}
                    aria-label={fillTemplate(text.classification, { name })}
                    value={asset.classification ?? ''}
                    onChange={(event) => {
                      const chosen = imageClassificationSchema.safeParse(event.target.value);
                      onAssetsChange(
                        describeFile(assets, asset.assetId, {
                          classification: chosen.success ? chosen.data : null,
                        }),
                      );
                    }}
                  >
                    <option value="">{text.chooseClassification}</option>
                    {imageClassificationSchema.options.map((option) => (
                      <option key={option} value={option}>
                        {strings.imageClassifications[option]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    className={[controls.input, styles.caption].join(' ')}
                    aria-label={fillTemplate(text.captionFor, { name })}
                    placeholder={text.caption}
                    value={asset.caption ?? ''}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                      }
                    }}
                    onChange={(event) => {
                      onAssetsChange(
                        describeFile(assets, asset.assetId, { caption: event.target.value }),
                      );
                    }}
                  />
                </>
              )}
              {drawn && (
                <button
                  type="button"
                  className={controls.pillButton}
                  onClick={() => void editDrawing(asset.assetId)}
                >
                  {text.editDrawing}
                </button>
              )}
              {picture && (
                <button
                  type="button"
                  className={styles.insert}
                  onClick={() => {
                    insert()?.image({
                      assetId: asset.assetId,
                      caption: asset.caption,
                      classification: asset.classification,
                    });
                  }}
                >
                  {text.insert}
                </button>
              )}
              <button
                type="button"
                className={controls.pillButton}
                title={text.removeNote}
                aria-label={`${text.remove}: ${name}`}
                onClick={() => {
                  onAssetsChange(detachFile(assets, asset.assetId));
                }}
              >
                {text.remove}
              </button>
              {forbidding.length > 0 && (
                <p role="alert" className={[controls.error, styles.wide].join(' ')}>
                  {fillTemplate(text.policy, { names: namesOf(forbidding) })}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <span className={controls.note}>{text.note}</span>
      {drawing !== null && (
        <DrawingTool
          initial={drawing.initial}
          onCancel={() => {
            setDrawing(null);
          }}
          onSaved={(asset) => {
            onFile(asset, drawing.like);
            setDrawing(null);
          }}
        />
      )}
    </section>
  );
}
