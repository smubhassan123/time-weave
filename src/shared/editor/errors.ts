/**
 * Thrown when a document points at something its lookup does not hold, or at a redirect that
 * never ends. Publishing guarantees that every referenced entity, event, source, asset, and
 * honorific is present and that redirects lead somewhere, so reaching this is a bug in the
 * caller that built the lookup.
 */
export class RichTextReferenceError extends Error {
  override readonly name = 'RichTextReferenceError';

  constructor(
    readonly kind: 'entity' | 'event' | 'source' | 'asset' | 'honorific',
    readonly id: string,
    readonly problem: 'missing' | 'redirect-cycle' = 'missing',
  ) {
    super(
      problem === 'missing'
        ? `Rich text refers to a missing ${kind}: ${id}`
        : `Rich text refers to a ${kind} whose redirects loop: ${id}`,
    );
  }
}
