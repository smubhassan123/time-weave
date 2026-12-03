'use client';

import { createContext } from 'react';

import type { SimilarEntityCandidate, SourceOption } from '@/shared/model';

/**
 * What the nodes shown inside the editor need to read their id (a mention shows a name, a
 * citation a source title). The editor provides it around its content.
 */
export interface EditorLookup {
  readonly people: ReadonlyMap<string, SimilarEntityCandidate>;
  readonly sources: ReadonlyMap<string, SourceOption>;
}

export const EMPTY_LOOKUP: EditorLookup = { people: new Map(), sources: new Map() };

export const EditorLookupContext = createContext<EditorLookup>(EMPTY_LOOKUP);
