import { splitOpening } from '@/shared/editor';
import { strings } from '@/shared/strings';

import styles from './person-about.module.css';
import { RichText } from './rich-text';

const text = strings.person.about;

/**
 * What the author wrote about the person (appearance, character, what they were known for), under
 * the summary: the opening paragraph, then "Read in full" for the rest. The rest is a
 * disclosure, so it needs no script and its button is the summary line.
 */
export function PersonAbout({ html }: { readonly html: string }) {
  const { opening, rest } = splitOpening(html);
  return (
    <section className={styles.about} aria-labelledby="about-heading">
      <h2 id="about-heading" className={styles.title}>
        {text.heading}
      </h2>
      <RichText html={opening} />
      {rest === '' ? null : (
        <details className={styles.more}>
          <summary className={styles.summary}>{text.readInFull}</summary>
          <RichText html={rest} />
        </details>
      )}
    </section>
  );
}
