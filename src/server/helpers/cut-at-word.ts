import 'server-only';

/**
 * The start of a text, at most `max` characters of it, cut between words and followed by an
 * ellipsis when something was left out. White space is collapsed to single spaces. A text of
 * one long word is cut at `max`.
 */
export function cutAtWord(text: string, max: number): string {
  const plain = text.replace(/\s+/gu, ' ').trim();
  const letters = Array.from(plain);
  if (letters.length <= max) {
    return plain;
  }
  // One more than `max`, so a word that ends exactly at `max` is kept whole.
  const head = letters.slice(0, max + 1).join('');
  const space = head.lastIndexOf(' ');
  const kept = space > 0 ? head.slice(0, space) : letters.slice(0, max).join('');
  return `${kept.replace(/[\s,;:.!?-]+$/u, '')}…`;
}
