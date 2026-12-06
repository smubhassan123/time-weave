import { initialOf } from '@/shared/helpers';

import { ArabicText } from './arabic-text';
import styles from './life-glyph.module.css';

const TONES = 7;

/** The class of one of the seven thread pigments, the same for the same id every time. */
function toneOf(id: string): string {
  let sum = 0;
  for (const letter of id) {
    sum += letter.charCodeAt(0);
  }
  return styles[`tone${String((sum % TONES) + 1)}`] ?? '';
}

/**
 * The round mark of a life: its first Arabic letter, or the first letter of its name in upper
 * case (`initialOf`), on the pigment its id picks. Decoration only, so it is hidden from readers of the page.
 */
export function LifeGlyph({
  id,
  name,
  arabic,
}: {
  readonly id: string;
  readonly name: string;
  readonly arabic: string | undefined;
}) {
  const glyph = initialOf(arabic ?? name);
  return (
    <span className={[styles.glyph, toneOf(id)].join(' ')} aria-hidden="true">
      {arabic === undefined ? glyph : <ArabicText>{glyph}</ArabicText>}
    </span>
  );
}
