/**
 * Thrown when a document points at something its lookup does not hold. Publishing guarantees
 * that every referenced entity, event, source, asset, and honorific is present, so reaching this
 * is a bug in the caller that built the lookup.
 */
export class RichTextReferenceError extends Error {
  override readonly name = 'RichTextReferenceError';

  constructor(
    readonly kind: 'entity' | 'honorific',
    readonly id: string,
  ) {
    super(`Rich text refers to a missing ${kind}: ${id}`);
  }
}
