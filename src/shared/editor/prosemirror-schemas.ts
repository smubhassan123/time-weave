import { getSchema } from '@tiptap/core';
import type { Schema } from '@tiptap/pm/model';

import { extensionsFor, type RichTextField } from './extensions';

/**
 * The ProseMirror schema of each field, built once from its extensions. It needs no DOM, so it
 * loads on the server, in the renderer's tests, and in the browser alike.
 */
export const richTextSchemas = {
  story: getSchema(extensionsFor('story')),
  about: getSchema(extensionsFor('about')),
  account: getSchema(extensionsFor('account')),
  pathNote: getSchema(extensionsFor('pathNote')),
  passage: getSchema(extensionsFor('passage')),
} satisfies Record<RichTextField, Schema>;
