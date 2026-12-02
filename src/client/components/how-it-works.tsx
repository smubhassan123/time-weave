import type { ReactNode } from 'react';

import { strings } from '@/shared/strings';

import styles from './how-it-works.module.css';

/** The three drawings of W1, in the order of the steps in the strings. */
const ICONS: readonly ReactNode[] = [
  <>
    <path d="M4 6 H17 C19 6 20 7 20 9 V28 C20 26.5 19 25.5 17 25.5 H4 Z M36 6 H23 C21 6 20 7 20 9 V28 C20 26.5 21 25.5 23 25.5 H36 Z" />
    <path d="M8 12 H15 M8 16 H15 M25 12 H32" className={styles.blue} />
  </>,
  <>
    <path d="M10 2 C 10 10, 18 13, 18 16 C 18 19, 10 22, 10 30" className={styles.blue} />
    <path d="M30 2 C 30 10, 22 13, 22 16 C 22 19, 30 22, 30 30" className={styles.purple} />
    <path d="M18 16 H22" className={styles.gilt} />
  </>,
  <>
    <path d="M12 2 V30 M20 2 V30 M28 2 V22" className={styles.grey} />
    <path d="M4 16 H36" className={styles.rubric} />
  </>,
];

/** "How Time Weave works": the three steps of W1, or their names alone on narrow screens (M1). */
export function HowItWorks() {
  const { heading, steps } = strings.home.how;
  return (
    <section className={styles.how} aria-labelledby="how-it-works">
      <h2 id="how-it-works" className={styles.heading}>
        {heading}
      </h2>
      <ul className={styles.steps}>
        {steps.map((step, index) => (
          <li key={step.title} className={styles.step}>
            <svg
              width="40"
              height="32"
              viewBox="0 0 40 32"
              aria-hidden="true"
              className={styles.icon}
            >
              {ICONS[index]}
            </svg>
            <span className={styles.title}>{step.title}</span>
            <span className={styles.body}>{step.body}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
