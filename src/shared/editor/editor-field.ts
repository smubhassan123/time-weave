import { RICH_TEXT_SCHEMA_VERSION } from '@/shared/model';

import type { RichTextField } from './extensions';
import { validateRichTextField } from './validate';
import type { RichTextResult } from './validate';

/**
 * A field as the editor's document becomes it when it is stored, or `null` when the author wrote
 * nothing (an editor always holds at least one empty paragraph, and a field with no text is
 * stored as no text). A quotation with no translation has nothing to keep, so it is left out.
 * The result is checked against the field's schema: what the editor builds is never trusted to
 * be a document.
 */
export function fieldOfEditorDoc<F extends RichTextField>(
  field: F,
  doc: unknown,
): RichTextResult<F> | null {
  const blocks: unknown = (doc as { content?: unknown } | null)?.content;
  const kept = Array.isArray(blocks)
    ? (blocks as { type?: unknown; attrs?: { translation?: unknown }; content?: unknown }[]).filter(
        (block) =>
          block.type !== 'quotation' ||
          (typeof block.attrs?.translation === 'string' && block.attrs.translation.trim() !== ''),
      )
    : [];
  const [only] = kept;
  const isEmpty =
    kept.length === 0 ||
    (kept.length === 1 &&
      only?.type === 'paragraph' &&
      (!Array.isArray(only.content) || only.content.length === 0));
  return isEmpty
    ? null
    : validateRichTextField(field, {
        schemaVersion: RICH_TEXT_SCHEMA_VERSION,
        doc: { type: 'doc', content: kept },
      });
}
