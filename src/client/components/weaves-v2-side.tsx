import Link from 'next/link';
import type { ReactNode } from 'react';

import { plural } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { LifeListItem } from './life-list';
import { LifeName } from './life-name';
import { WeaveV2Years } from './weave-v2-years';
import { PeriodWords } from './weaves-v2-period';
import type { PeriodOption } from './weaves-v2-period';
import styles from './weaves-v2-side.module.css';

const text = strings.weavesV2;

/**
 * How many periods and how many pairs of people the side column suggests: periods of history
 * (Mubashir, 2026-12-19, M97, after 2026-12-11), pairs as before.
 */
export const SUGGESTED_PERIODS = 4;
export const SUGGESTED_PAIRS = 3;

/** A life of a suggested weave, with the names a row shows it by. */
export type SuggestedLife = Pick<LifeListItem, 'id' | 'name' | 'arabic' | 'honorific'>;

/**
 * The periods to suggest (M97): the top-level periods, those with years on both sides that lie
 * inside no other period, in the time order they come in, at most `SUGGESTED_PERIODS`. A period
 * open on a side is never suggested, whatever it counts. Every other period is found through the
 * search.
 */
export function suggestedPeriods(periods: readonly PeriodOption[]): PeriodOption[] {
  return periods
    .filter((period) => period.parent === null && period.years !== null)
    .slice(0, SUGGESTED_PERIODS);
}

/** One two-line row of the list: what it opens, its title, the line under it, and a chevron. */
function Row({
  href,
  period = false,
  title,
  meta,
}: {
  readonly href: string;
  readonly period?: boolean;
  readonly title: ReactNode;
  readonly meta: ReactNode;
}) {
  return (
    <li>
      <Link href={href} className={[styles.suggestion, period ? styles.period : ''].join(' ')}>
        <span className={styles.text}>
          <span className={styles.title}>{title}</span>
          <span className={styles.meta}>{meta}</span>
        </span>
        <span className={styles.chevron} aria-hidden="true">
          ›
        </span>
      </Link>
    </li>
  );
}

/**
 * "Suggested weaves", the one section of the landing's side column: pairs of people first (M106),
 * then a few periods (a thin gilt mark on the left) and "Pick years" (M93, which opens the Years
 * dialog), each a two-line row that opens the canvas for it.
 */
export function WeavesV2Suggested({
  release,
  periods,
  weaves,
}: {
  readonly release: number | null;
  /** The periods to suggest, from `suggestedPeriods`. */
  readonly periods: readonly PeriodOption[];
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
          <Row
            key={`${first.id}-${second.id}`}
            href={hrefs.weavesV2(release, { entities: [first.id, second.id] })}
            title={
              <>
                <LifeName name={first.name} arabic={first.arabic} honorific={first.honorific} />{' '}
                {text.suggestedWith}{' '}
                <LifeName name={second.name} arabic={second.arabic} honorific={second.honorific} />
              </>
            }
            meta={plural(shared, strings.compare.sharedCount)}
          />
        ))}
        {periods.map((period) => (
          <Row
            key={period.id}
            href={hrefs.weavesV2(release, { period: period.id })}
            period
            title={period.name}
            meta={<PeriodWords period={period} />}
          />
        ))}
        <li>
          <WeaveV2Years release={release} state={{}} className={styles.suggestion}>
            <span className={styles.text}>
              <span className={styles.title}>{text.years.pickRow}</span>
              <span className={styles.meta}>{text.years.pickRowMeta}</span>
            </span>
            <span className={styles.chevron} aria-hidden="true">
              ›
            </span>
          </WeaveV2Years>
        </li>
      </ul>
    </section>
  );
}
