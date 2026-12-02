import { ArabicText } from './arabic-text';

/**
 * A name in both scripts. The reader's choice (transliteration, Arabic, or both) is applied
 * by CSS on `data-names`, so the server HTML is the same for everyone. A name with no Arabic
 * form always shows its transliteration.
 */
export function EntityName({
  transliteration,
  arabic,
}: {
  transliteration: string;
  arabic?: string;
}) {
  if (arabic === undefined) {
    return (
      <span className="name-latin" data-solo="">
        {transliteration}
      </span>
    );
  }
  return (
    <>
      <span className="name-latin">{transliteration}</span>
      <span className="name-arabic">
        <ArabicText>{arabic}</ArabicText>
      </span>
    </>
  );
}
