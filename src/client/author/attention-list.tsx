'use client';

import Link from 'next/link';
import { useState } from 'react';

import { fillTemplate } from '@/shared/helpers';
import { blocksPublishing } from '@/shared/model';
import type { AttentionItem, AttentionKind } from '@/shared/model';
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
 * The kinds the list holds, in the order they first appear, each with how many rows it has.
 */
function kindCounts(items: readonly AttentionItem[]): Map<AttentionKind, number> {
  const counts = new Map<AttentionKind, number>();
  for (const { kind } of items) {
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  return counts;
}

/**
 * "Needs attention before publishing" (W13): a row for everything the check found, each with a
 * link to where it is fixed, then the quiet findings (dashed chips) that never block. When the
 * list holds more than one kind, a row of toggle buttons ("All" and one per kind, with its
 * count) narrows it to one kind; the choice lives in this component only. When the data stops
 * the check before the engine runs, it says clashes are not known yet.
 */
export function AttentionList({
  items,
  clashesUnknown,
}: {
  readonly items: readonly AttentionItem[];
  readonly clashesUnknown: boolean;
}) {
  const [chosen, choose] = useState<AttentionKind | null>(null);
  const counts = kindCounts(items);
  // A kind that is no longer in the list (after a fix and a refresh) shows everything again.
  const kind = chosen !== null && counts.has(chosen) ? chosen : null;
  const shown = kind === null ? items : items.filter((item) => item.kind === kind);
  return (
    <section className={styles.section} aria-labelledby="attention-heading">
      <h2 id="attention-heading" className={styles.sectionTitle}>
        {text.heading}
      </h2>
      {clashesUnknown && <p className={styles.note}>{text.invalidNote}</p>}
      {counts.size > 1 && (
        <div role="group" aria-label={text.filter.label} className={styles.filter}>
          <button
            type="button"
            className={styles.filterAll}
            aria-pressed={kind === null}
            onClick={() => {
              choose(null);
            }}
          >
            {fillTemplate(text.filter.all, { count: items.length })}
          </button>
          {[...counts].map(([each, count]) => (
            <button
              key={each}
              type="button"
              className={blocksPublishing(each) ? styles.filterButton : styles.filterButtonQuiet}
              aria-pressed={kind === each}
              onClick={() => {
                choose(each);
              }}
            >
              {fillTemplate(text.filter.kind, { kind: text.kinds[each], count })}
            </button>
          ))}
        </div>
      )}
      {items.length === 0 ? (
        <p className={styles.note}>{text.empty}</p>
      ) : (
        <ul className={styles.list}>
          {shown.map((item, index) => (
            <AttentionRow key={index} item={item} />
          ))}
        </ul>
      )}
    </section>
  );
}
