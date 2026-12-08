import { strings } from '@/shared/strings';

import styles from './home-hero.module.css';

/** The headline of the home page: the same for every reader, so its loading state shows it too. */
export function HomeHero() {
  const { home: text } = strings;
  return (
    <section className={styles.hero}>
      <span className={styles.eyebrow}>{text.eyebrow}</span>
      <h1 className={styles.heading}>
        {text.headingLead} <span className={styles.emphasis}>{text.headingEmphasis}</span>
      </h1>
      <p className={styles.intro}>{text.intro}</p>
    </section>
  );
}
