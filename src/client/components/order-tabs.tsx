'use client';

import { useState } from 'react';

import { fillTemplate } from '@/shared/helpers';
import type { OrderComparison } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './order-tabs.module.css';

/**
 * "Before or after?" (W8, M10): the event against its neighbours, one tab each, with the answer
 * in plain words. The answers were worked out on the server, so a tab only picks which to show.
 */
export function OrderTabs({
  eventTitle,
  comparisons,
}: {
  eventTitle: string;
  comparisons: readonly OrderComparison[];
}) {
  const [chosen, setChosen] = useState(comparisons[0]?.id);
  const words = strings.reading.order;
  const current = comparisons.find((comparison) => comparison.id === chosen) ?? comparisons[0];
  if (current === undefined) {
    return null;
  }
  return (
    <section className={styles.order} aria-labelledby="order-heading">
      <h2 id="order-heading" className={styles.heading}>
        {words.heading}
      </h2>
      <div
        className={styles.tabs}
        role="group"
        aria-label={fillTemplate(words.compare, { event: eventTitle })}
      >
        <span className={styles.lead}>{fillTemplate(words.compare, { event: eventTitle })}</span>
        {comparisons.map((comparison) => (
          <button
            key={comparison.id}
            type="button"
            className={styles.tab}
            aria-pressed={comparison.id === current.id}
            onClick={() => {
              setChosen(comparison.id);
            }}
          >
            {comparison.title}
          </button>
        ))}
      </div>
      <p className={styles.answer} data-unknown={current.answer === 'unknown' ? '' : undefined}>
        <b>{current.words.head}</b> <span className={styles.detail}>{current.words.detail}</span>
      </p>
    </section>
  );
}
