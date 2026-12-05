'use client';

import { useEffect, useRef, useState } from 'react';

import { parseYouTubeLink } from '@/shared/editor';
import type { YouTubeSpan } from '@/shared/editor';
import { strings } from '@/shared/strings';

import styles from './rich-text-editor.module.css';

const text = strings.richTextEditor.media;
const toolbar = strings.richTextEditor.toolbar;

/** The accept list of the file chooser: the image types the app takes. */
const IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/gif';

/**
 * The toolbar's Media menu (plan 7.9): an image from a file, a sketch, or a YouTube video. Each
 * choice hands over to the media tools; the video asks for its link in a panel under the toolbar.
 */
export function MediaMenu({
  onFiles,
  onDraw,
  onVideo,
}: {
  readonly onFiles: (files: readonly File[]) => void;
  readonly onDraw: () => void;
  readonly onVideo: () => void;
}) {
  const [open, setOpen] = useState(false);
  const chooser = useRef<HTMLInputElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) {
      first.current?.focus();
    }
  }, [open]);

  // Escape closes the menu from anywhere on the page, as a menu does.
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const close = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const choose = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  return (
    <div className={styles.mediaMenu}>
      <button
        type="button"
        className={styles.tool}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={toolbar.mediaLabel}
        title={toolbar.mediaLabel}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {toolbar.media}
      </button>
      {open && (
        <div role="menu" aria-label={text.menu} className={styles.mediaMenuList}>
          <button
            ref={first}
            type="button"
            role="menuitem"
            className={styles.mediaMenuItem}
            onClick={() => {
              setOpen(false);
              chooser.current?.click();
            }}
          >
            {text.upload}
          </button>
          <button
            type="button"
            role="menuitem"
            className={styles.mediaMenuItem}
            onClick={choose(onDraw)}
          >
            {text.draw}
          </button>
          <button
            type="button"
            role="menuitem"
            className={styles.mediaMenuItem}
            onClick={choose(onVideo)}
          >
            {text.video}
          </button>
        </div>
      )}
      <input
        ref={chooser}
        type="file"
        hidden
        multiple
        accept={IMAGE_TYPES}
        aria-label={text.fileLabel}
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])]);
          event.target.value = '';
        }}
      />
    </div>
  );
}

/** Asks for a YouTube link, with the start time it carries, and adds the video to the text. */
export function VideoLinkPanel({
  onAdd,
  onClose,
}: {
  readonly onAdd: (span: YouTubeSpan) => void;
  readonly onClose: () => void;
}) {
  const [link, setLink] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
  }, []);

  function add() {
    const span = parseYouTubeLink(link);
    if (span === null) {
      setProblem(text.videoNotLink);
    } else {
      onAdd(span);
    }
  }

  return (
    <div className={styles.mediaPanel}>
      <label className={styles.videoField}>
        <span>{text.videoLink}</span>
        <input
          ref={input}
          type="url"
          value={link}
          placeholder={text.videoLinkPlaceholder}
          aria-invalid={problem !== null}
          onChange={(event) => {
            setLink(event.target.value);
            setProblem(null);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              onClose();
            } else if (event.key === 'Enter') {
              // Enter here must not save the record's form.
              event.preventDefault();
              add();
            }
          }}
        />
      </label>
      <button type="button" className={styles.mediaButtonPrimary} onClick={add}>
        {text.videoInsert}
      </button>
      <button type="button" className={styles.mediaButton} onClick={onClose}>
        {text.close}
      </button>
      {problem !== null && (
        <p role="alert" className={styles.imageWarning}>
          {problem}
        </p>
      )}
    </div>
  );
}
