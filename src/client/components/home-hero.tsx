import { strings } from '@/shared/strings';

import { ArabicText } from './arabic-text';
import { HeroWeave } from './hero-weave';
import styles from './home-hero.module.css';

/**
 * The headline of the home page, set as a dictionary entry: the same for every reader, so its
 * loading state shows it too.
 */
export function HomeHero() {
  const { home: text } = strings;
  const { entry } = text;
  return (
    <section className={styles.hero}>
      <div className={styles.entry}>
        <h1 className={styles.heading}>
          <span aria-hidden="true">{entry.headword}</span>
          <span className="visually-hidden">{text.title}</span>{' '}
          <ArabicText>{text.titleArabic}</ArabicText>
        </h1>
        <p className={styles.grammar}>
          <span className={styles.pronunciation}>{entry.pronunciation}</span>{' '}
          <i className={styles.label}>{entry.partOfSpeech}</i> {entry.singularOpen}
          <i className={styles.label}>{entry.singularLabel}</i> {entry.singular}{' '}
          <ArabicText>{entry.singularArabic}</ArabicText>
          {entry.singularClose}
        </p>
        <ol className={styles.senses}>
          {entry.senses.map((sense, index) => (
            <li key={sense} className={styles.sense}>
              <span className={styles.number} aria-hidden="true">
                {index + 1}
              </span>
              <span>{sense}</span>
            </li>
          ))}
        </ol>
        <p className={styles.origin}>
          {entry.origin.before}
          <i>{entry.origin.root}</i>
          {entry.origin.after}
        </p>
        <p className={styles.intro}>{text.intro}</p>
      </div>
      <div className={styles.art}>
        <HeroWeave />
      </div>
    </section>
  );
}
