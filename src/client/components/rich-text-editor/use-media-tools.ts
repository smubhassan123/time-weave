'use client';

import type { Editor } from '@tiptap/react';
import { useEffect, useState } from 'react';

import { authorApi } from '@/client/api/author-api';
import { uploadFile, uploadMediaTypeOf } from '@/client/api/upload-file';
import type { YouTubeSpan } from '@/shared/editor';
import { fillTemplate } from '@/shared/helpers';
import type { AssetSummary, Drawing } from '@/shared/model';
import { strings } from '@/shared/strings';

import { insertBlock } from './insert-block';
import type { EditorMedia, MediaInsert } from './media';

const text = strings.richTextEditor.media;

/** The drawing tool, open on a new drawing or on the strokes of one being edited. */
export interface OpenDrawing {
  readonly initial: Drawing | null;
  readonly onSaved: (asset: AssetSummary) => void;
}

/** What the story editor does with media: the toolbar, drag, and paste all go through it. */
export interface MediaTools {
  /** Files in flight: shown as a placeholder until the server has verified each. */
  readonly uploads: readonly { readonly key: number; readonly name: string }[];
  readonly failures: readonly string[];
  readonly dismissFailures: () => void;
  readonly drawing: OpenDrawing | null;
  readonly closeDrawing: () => void;
  /** Uploads image files and puts each into the text once it is verified. */
  readonly addImages: (files: readonly File[]) => void;
  readonly addVideo: (span: YouTubeSpan) => void;
  readonly newDrawing: () => void;
  readonly editDrawing: (assetId: string, onSaved: (asset: AssetSummary) => void) => void;
}

/** True for a file the story can hold as an image (a PDF is attached, not embedded). */
export const isImageFile = (file: Pick<File, 'type'>): boolean => {
  const type = uploadMediaTypeOf(file);
  return type !== null && type !== 'application/pdf';
};

let nextKey = 0;

/** How an editor takes an image or a video in: after the block the caret is in. */
const insertersOf = (editor: Editor): MediaInsert => ({
  image: (image) => {
    insertBlock(editor, { type: 'image', attrs: { ...image, width: 'column' } });
  },
  video: (span) => {
    insertBlock(editor, { type: 'video', attrs: { ...span } });
  },
});

/**
 * The media tools of one story editor. An image goes into the text only after the server has
 * verified its file, so the text never holds an upload that cannot be attached; until then the
 * upload shows as a placeholder.
 */
export function useMediaTools(editor: Editor | null, media: EditorMedia | undefined): MediaTools {
  const [uploads, setUploads] = useState<MediaTools['uploads']>([]);
  const [failures, setFailures] = useState<readonly string[]>([]);
  const [drawing, setDrawing] = useState<OpenDrawing | null>(null);
  const registerInsert = media?.registerInsert;

  const fail = (message: string) => {
    setFailures((current) => [...current, message]);
  };

  const insert = editor === null ? null : insertersOf(editor);

  // The media list beside the editor inserts at the cursor through these.
  useEffect(() => {
    if (editor === null || registerInsert === undefined) {
      return undefined;
    }
    registerInsert(insertersOf(editor));
    return () => {
      registerInsert(null);
    };
  }, [editor, registerInsert]);

  async function addImage(file: File): Promise<void> {
    if (!isImageFile(file)) {
      fail(fillTemplate(text.notImage, { name: file.name }));
      return;
    }
    const key = nextKey++;
    setUploads((current) => [...current, { key, name: file.name }]);
    const result = await uploadFile(file);
    setUploads((current) => current.filter((upload) => upload.key !== key));
    if (!result.ok) {
      fail(fillTemplate(text.uploadFailed, { name: file.name, message: result.error.message }));
      return;
    }
    media?.onFile(result.data);
    insert?.image({ assetId: result.data.id, caption: null, classification: null });
  }

  return {
    uploads,
    failures,
    dismissFailures: () => {
      setFailures([]);
    },
    drawing,
    closeDrawing: () => {
      setDrawing(null);
    },
    addImages: (files) => {
      for (const file of files) {
        void addImage(file);
      }
    },
    addVideo: (span) => {
      insert?.video(span);
    },
    newDrawing: () => {
      setDrawing({
        initial: null,
        onSaved: (asset) => {
          media?.onFile(asset);
          insert?.image({ assetId: asset.id, caption: null, classification: null });
        },
      });
    },
    editDrawing: (assetId, onSaved) => {
      void authorApi.readDrawing(assetId).then((result) => {
        if (result.ok) {
          setDrawing({
            initial: result.data.drawing,
            onSaved: (asset) => {
              media?.onFile(asset);
              onSaved(asset);
            },
          });
        } else {
          fail(
            fillTemplate(strings.richTextEditor.drawing.loadFailed, {
              message: result.error.message,
            }),
          );
        }
      });
    },
  };
}
