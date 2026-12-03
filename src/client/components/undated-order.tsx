import Link from 'next/link';

import { fillTemplate } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './undated-order.module.css';

const text = strings.undated;

export interface UndatedItem {
  readonly id: string;
  readonly title: string;
  /** Whether the life's reading list has the event: a phase or an office is not read, so no link. */
  readonly readable: boolean;
}

export interface UndatedNodeItem extends UndatedItem {
  /** The titles of the events it is known to come after. */
  readonly after: readonly string[];
}

export interface UndatedOrderProps {
  readonly release: number;
  readonly lifeId: string;
  /** Each connected group as its ranks, earliest first (a rank has no known order within it). */
  readonly branches: readonly (readonly (readonly UndatedNodeItem[])[])[];
  readonly alone: readonly UndatedItem[];
}

function Card({
  release,
  lifeId,
  event,
  after = [],
}: {
  release: number;
  lifeId: string;
  event: UndatedItem;
  after?: readonly string[];
}) {
  const content = (
    <>
      <span className={styles.tag}>{text.dateUnknown}</span>
      <span className={styles.title}>{event.title}</span>
      {after.length === 0 ? null : (
        <span className={styles.after}>
          {fillTemplate(text.after, { titles: after.join(', ') })}
        </span>
      )}
    </>
  );
  return event.readable ? (
    <Link href={hrefs.lifeReading(release, lifeId, event.id)} className={styles.card}>
      {content}
    </Link>
  ) : (
    <div className={styles.card}>{content}</div>
  );
}

/**
 * Undated events drawn by their order alone (W9, M11): each connected group is a branching
 * order, earliest rank first, and the events of one rank sit side by side with the words that
 * their order is not known. Each says what it follows, so the branches read in words too.
 * Spacing is never time, and groups with no order between them are drawn apart.
 */
export function UndatedOrder({ release, lifeId, branches, alone }: UndatedOrderProps) {
  return (
    <div className={styles.order}>
      {branches.length < 2 ? null : <p className={styles.separate}>{text.separate}</p>}
      {branches.map((ranks) => (
        <ol
          key={ranks
            .flat()
            .map((node) => node.id)
            .join()}
          className={styles.ranks}
          aria-label={text.groupLabel}
        >
          {ranks.map((rank) => (
            <li key={rank.map((node) => node.id).join()} className={styles.rank}>
              <ul className={styles.nodes}>
                {rank.map((node) => (
                  <li key={node.id} className={styles.node}>
                    <Card release={release} lifeId={lifeId} event={node} after={node.after} />
                  </li>
                ))}
              </ul>
              {rank.length < 2 ? null : <p className={styles.unknown}>{text.orderUnknown}</p>}
            </li>
          ))}
        </ol>
      ))}
      {alone.length === 0 ? null : (
        <section className={styles.alone} aria-labelledby="alone-heading">
          <h2 id="alone-heading" className={styles.aloneHeading}>
            {text.alone.heading}
          </h2>
          <ul className={styles.nodes}>
            {alone.map((event) => (
              <li key={event.id} className={styles.node}>
                <Card release={release} lifeId={lifeId} event={event} />
              </li>
            ))}
          </ul>
          <p className={styles.aloneNote}>{text.alone.note}</p>
        </section>
      )}
    </div>
  );
}
