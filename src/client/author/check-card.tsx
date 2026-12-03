'use client';

import { fillTemplate, plural } from '@/shared/helpers';
import type { CheckResponse } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './aside.module.css';

const text = strings.author.entity.editor.aside;

/** The most findings listed in the aside; the rest are counted. */
const MAX_LISTED = 5;

/** How the workspace checks out (plan 7.2), in the aside of every editor. */
export function CheckCard({ check }: { readonly check: CheckResponse | null }) {
  if (check === null) {
    return (
      <section className={styles.card}>
        <p className={styles.body}>{text.check.notChecked}</p>
      </section>
    );
  }
  const findings =
    check.status === 'contradiction'
      ? check.contradictions.map((item) => item.message)
      : check.problems.map((item) => item.message);
  return (
    <section className={styles.card} aria-label={strings.author.shell.check.label}>
      <p className={check.status === 'consistent' ? styles.good : styles.warning}>
        {text.check[check.status]}
      </p>
      {findings.length > 0 && (
        <ul className={styles.findings}>
          {findings.slice(0, MAX_LISTED).map((message, index) => (
            <li key={index}>{message}</li>
          ))}
        </ul>
      )}
      {findings.length > MAX_LISTED && (
        <p className={styles.note}>
          {fillTemplate(text.check.more, { count: findings.length - MAX_LISTED })}
        </p>
      )}
      {check.pendingRuleIds.length > 0 && (
        <p className={styles.note}>{plural(check.pendingRuleIds.length, text.check.pending)}</p>
      )}
    </section>
  );
}
