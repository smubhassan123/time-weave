import Link from 'next/link';

import { fillTemplate } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './also-alive-section.module.css';
import { DateLabel } from './date-label';
import type { LifeListItem } from './life-list';
import { LifeName } from './life-name';

const text = strings.reading.alsoAlive;

export interface AlsoAliveSectionProps {
  readonly release: number;
  /** The life being read, and its name for the link's label. */
  readonly life: { readonly id: string; readonly name: string };
  /** The event they were alive at: the weave opens there. */
  readonly eventId: string;
  readonly lives: readonly Pick<
    LifeListItem,
    'id' | 'name' | 'arabic' | 'honorific' | 'lifespan'
  >[];
}

/**
 * "Also alive then" (W2): a few lives the engine entails were alive when the event began, each
 * a link that weaves it beside the life being read, at this event. A life whose dates leave it
 * only possibly alive is not named here, and an event with no dates names no one, so the section
 * is left out.
 */
export function AlsoAliveSection({ release, life, eventId, lives }: AlsoAliveSectionProps) {
  if (lives.length === 0) {
    return null;
  }
  return (
    <section className={styles.section} aria-labelledby="also-alive-heading">
      <h2 id="also-alive-heading" className={styles.heading}>
        {text.heading}
      </h2>
      <ul className={styles.rows}>
        {lives.map((other) => (
          <li key={other.id}>
            <Link
              href={hrefs.comparison(release, {
                entities: [life.id, other.id],
                mode: 'lanes',
                eventId,
              })}
              className={styles.row}
              aria-label={fillTemplate(text.weaveLabel, { name: other.name, life: life.name })}
            >
              <span className={styles.who}>
                <span className={styles.name}>
                  <LifeName name={other.name} arabic={other.arabic} honorific={other.honorific} />
                </span>
                {other.lifespan === null ? null : (
                  <span className={styles.years}>
                    <DateLabel {...other.lifespan} />
                  </span>
                )}
              </span>
              <span className={styles.weave} aria-hidden="true">
                {text.weave}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
