import Link from 'next/link';

import { plural } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { LifeListItem } from './life-list';
import { LifeName } from './life-name';
import { PeriodWords } from './weaves-v2-period';
import type { PeriodOption } from './weaves-v2-period';
import styles from './weaves-v2-side.module.css';

const text = strings.weavesV2;

/** A life of a suggested weave, with the names a row shows it by. */
export type SuggestedLife = Pick<LifeListItem, 'id' | 'name' | 'arabic' | 'honorific'>;

/** "A period": the release's periods as compact cards, each opening the canvas for that period. */
export function WeavesV2Periods({
  release,
  periods,
}: {
  readonly release: number | null;
  readonly periods: readonly PeriodOption[];
}) {
  return (
    <section className={styles.section} aria-labelledby="weaves-v2-periods">
      <h2 id="weaves-v2-periods" className={styles.heading}>
        {text.periodsHeading}
      </h2>
      <ul className={styles.cards}>
        {periods.map((period) => (
          <li key={period.id}>
            <Link href={hrefs.weavesV2(release, { period: period.id })} className={styles.card}>
              <span className={styles.title}>{period.name}</span>
              <span className={styles.meta}>
                <PeriodWords period={period} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Suggested weaves": pairs of people, each a two-line row opening the canvas for that pair. */
export function WeavesV2Suggested({
  release,
  weaves,
}: {
  readonly release: number | null;
  readonly weaves: readonly {
    readonly lives: readonly [SuggestedLife, SuggestedLife];
    readonly shared: number;
  }[];
}) {
  return (
    <section className={styles.section} aria-labelledby="weaves-v2-suggested">
      <h2 id="weaves-v2-suggested" className={styles.heading}>
        {text.suggestedHeading}
      </h2>
      <ul className={styles.suggested}>
        {weaves.map(({ lives: [first, second], shared }) => (
          <li key={`${first.id}-${second.id}`}>
            <Link
              href={hrefs.weavesV2(release, { entities: [first.id, second.id] })}
              className={styles.suggestion}
            >
              <span className={styles.text}>
                <span className={styles.title}>
                  <LifeName name={first.name} arabic={first.arabic} honorific={first.honorific} />{' '}
                  {text.suggestedWith}{' '}
                  <LifeName
                    name={second.name}
                    arabic={second.arabic}
                    honorific={second.honorific}
                  />
                </span>
                <span className={styles.meta}>{plural(shared, strings.compare.sharedCount)}</span>
              </span>
              <span className={styles.chevron} aria-hidden="true">
                ›
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
