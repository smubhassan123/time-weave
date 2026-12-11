import { strings } from '@/shared/strings';

import { ArabicText } from './arabic-text';
import styles from './home-hero.module.css';

/** The headline of the home page: the same for every reader, so its loading state shows it too. */
export function HomeHero() {
  const { home: text } = strings;
  return (
    <section className={styles.hero}>
      <h1 className={styles.heading}>
        {text.title} <ArabicText>{text.titleArabic}</ArabicText>
      </h1>
      <p className={styles.meaning}>
        {text.meaning.before}
        <ArabicText>{text.meaning.arabic}</ArabicText>
        {text.meaning.after}
      </p>
      <p className={styles.intro}>{text.intro}</p>
    </section>
  );
}
