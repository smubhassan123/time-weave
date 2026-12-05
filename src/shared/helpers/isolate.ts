/**
 * The text as a bidirectionally isolated run (Unicode first-strong isolate), for places that
 * hold plain text only, such as a page title or an `aria-label`, where `<bdi>` cannot go. An
 * Arabic name inside an English sentence then keeps its own direction and does not reorder the
 * words around it.
 */
export function isolate(text: string): string {
  return `⁨${text}⁩`;
}
