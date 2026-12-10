/**
 * A small open book for an event that has passages tied to it (M56): above a mark on the current
 * weave's canvas, and beside the count on a row of weave v2's storyline. The words say it too, so
 * the drawing is hidden from a screen reader; where it sits is the caller's `className`.
 */
export function PassageMarker({ className }: { readonly className: string | undefined }) {
  return (
    <svg className={className} viewBox="0 0 10 8" aria-hidden="true">
      <path d="M1 1.5C3 .8 4.3 1 5 1.8 5.7 1 7 .8 9 1.5V7C7 6.3 5.7 6.5 5 7.2 4.3 6.5 3 6.3 1 7Z" />
    </svg>
  );
}
