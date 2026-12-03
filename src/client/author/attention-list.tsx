'use client';

import Link from 'next/link';

import { blocksPublishing } from '@/shared/model';
import type { AttentionItem } from '@/shared/model';
import { strings } from '@/shared/strings';

import { targetRoute } from './author-routes';
import styles from './overview.module.css';

const text = strings.author.workspace.attention;

function AttentionRow({ item }: { readonly item: AttentionItem }) {
  return (
    <li className={styles.row}>
      <span className={blocksPublishing(item.kind) ? styles.chip : styles.chipQuiet}>
        {text.kinds[item.kind]}
      </span>
      <span className={styles.rowText}>
        <span className={styles.rowTitle}>{item.title}</span>
        <span className={styles.rowDetail}>{item.detail}</span>
        {item.rules.length > 0 && (
          <ul className={styles.rules}>
            {item.rules.map((rule, index) => (
              <li key={index}>
                {rule.target === null ? (
                  rule.text
                ) : (
                  <Link href={targetRoute(rule.target)}>{rule.text}</Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </span>
      {item.target !== null && (
        <Link href={targetRoute(item.target)} className={styles.action}>
          {text.actions[item.kind]}
        </Link>
      )}
    </li>
  );
}

/**
 * "Needs attention before publishing" (W13): a row for everything the check found, each with a
 * link to where it is fixed, then the quiet findings (dashed chips) that never block. When the
 * data stops the check before the engine runs, it says clashes are not known yet.
 */
export function AttentionList({
  items,
  clashesUnknown,
}: {
  readonly items: readonly AttentionItem[];
  readonly clashesUnknown: boolean;
}) {
  return (
    <section className={styles.section} aria-labelledby="attention-heading">
      <h2 id="attention-heading" className={styles.sectionTitle}>
        {text.heading}
      </h2>
      {clashesUnknown && <p className={styles.note}>{text.invalidNote}</p>}
      {items.length === 0 ? (
        <p className={styles.note}>{text.empty}</p>
      ) : (
        <ul className={styles.list}>
          {items.map((item, index) => (
            <AttentionRow key={index} item={item} />
          ))}
        </ul>
      )}
    </section>
  );
}
