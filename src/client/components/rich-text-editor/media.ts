'use client';

import { createContext } from 'react';

import { entityAllowsFigurativeImages, isFigurativeImage } from '@/shared/conventions';
import type { YouTubeSpan } from '@/shared/editor';
import type { AssetSummary, ImageClassification, SimilarEntityCandidate } from '@/shared/model';

/** Where the author's own pages read an asset's file (the bucket is private). */
export const assetUrl = (assetId: string): string => `/author/assets/${assetId}`;

/** What the imagery policy needs to know of a person an image goes with. */
export type MediaPerson = Pick<
  SimilarEntityCandidate,
  'displayName' | 'honorificKey' | 'imageryPolicy'
>;

/** What the author says about an image: the two things publishing requires. */
export interface ImageDescription {
  readonly caption: string | null;
  readonly classification: ImageClassification | null;
}

/** What goes into the text as an image block. */
export interface ImageInsert extends ImageDescription {
  readonly assetId: string;
}

/**
 * How the text takes media in, offered by the editor of a story to what sits beside it (the
 * event's media list inserts at the cursor). The editor sets it when it is ready.
 */
export interface MediaInsert {
  readonly image: (image: ImageInsert) => void;
  readonly video: (span: YouTubeSpan) => void;
}

/**
 * What the story editor needs of the record's media: the files it knows, who an image goes with
 * (to warn about the imagery policy), and where to report what happens. Absent for a field that
 * has no media.
 */
export interface EditorMedia {
  readonly files: ReadonlyMap<string, AssetSummary>;
  /** The entities an image in this text goes with: an event's participants, or the entity. */
  readonly involved: readonly MediaPerson[];
  /** A file was uploaded or drawn: the record learns of it. */
  readonly onFile: (asset: AssetSummary) => void;
  /** An image block was given a caption or classification: the record's list follows. */
  readonly onDescribe?: (assetId: string, description: ImageDescription) => void;
  /**
   * Called with how the editor takes media in once it is ready, and with `null` when it goes:
   * the media list inserts at the cursor through it.
   */
  readonly registerInsert?: (insert: MediaInsert | null) => void;
}

/** The people whose imagery policy an image of a person breaks; none for any other image. */
export function forbiddingPeople(
  classification: string | null | undefined,
  involved: readonly MediaPerson[],
): MediaPerson[] {
  return isFigurativeImage(classification)
    ? involved.filter((entity) => !entityAllowsFigurativeImages(entity))
    : [];
}

export const namesOf = (people: readonly MediaPerson[]): string =>
  people.map((entity) => entity.displayName).join(' and ');

/** What the nodes inside the editor need to show and change media. */
export interface MediaTools {
  readonly files: ReadonlyMap<string, AssetSummary>;
  readonly involved: readonly MediaPerson[];
  readonly describe: (assetId: string, description: ImageDescription) => void;
  /** Opens the drawing tool on a drawing; `onSaved` gets the new asset it was saved as. */
  readonly editDrawing: (assetId: string, onSaved: (asset: AssetSummary) => void) => void;
}

export const MediaToolsContext = createContext<MediaTools | null>(null);
