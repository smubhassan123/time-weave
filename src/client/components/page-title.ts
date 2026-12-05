import type { Metadata } from 'next';

import { isolate } from '@/shared/helpers';

/**
 * The `<title>` of a page: what is read, then where it is read ("Battle of Badr · The life of
 * ʿAlī"). A title is plain text, so each part is bidi-isolated: an Arabic name in one part does
 * not reorder the others.
 */
export const titled = (...parts: readonly string[]): Metadata => ({
  title: parts.map(isolate).join(' · '),
});
