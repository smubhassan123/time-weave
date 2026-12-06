'use client';

import { createContext } from 'react';

import type {
  HadithCollection,
  PassageOption,
  SimilarEntityCandidate,
  SourceOption,
} from '@/shared/model';

/** The passages a quotation can be taken from, and the collections that name a hadith. */
export interface PassagesOffered {
  readonly passages: readonly PassageOption[];
  readonly collections: readonly HadithCollection[];
}

/**
 * What the nodes shown inside the editor need to read their id (a mention shows a name, a
 * citation a source title). The editor provides it around its content.
 */
export interface EditorLookup {
  readonly people: ReadonlyMap<string, SimilarEntityCandidate>;
  readonly sources: ReadonlyMap<string, SourceOption>;
  /** The passages a quotation can be taken from; none where the field is not offered them. */
  readonly passages: PassagesOffered;
}

export const NO_PASSAGES: PassagesOffered = { passages: [], collections: [] };

export const EMPTY_LOOKUP: EditorLookup = {
  people: new Map(),
  sources: new Map(),
  passages: NO_PASSAGES,
};

export const EditorLookupContext = createContext<EditorLookup>(EMPTY_LOOKUP);
