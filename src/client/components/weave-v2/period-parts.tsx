import Link from 'next/link';
import type { ReactNode } from 'react';

import type { DateWords } from '@/shared/calendar';
import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import { PeriodWords } from '../weaves-v2-period';

import styles from './period-parts.module.css';

const text = strings.weavesV2.canvas;

/** A period next to the one in view, and the address of its weave. */
export interface PeriodLink {
  readonly name: string;
  readonly href: string;
}

/**
 * The header band of a period or of a range of years (M87, M93): its title, "years · N events ·
 * M might fall here" (the years are a period's own words, left out when it has none, and the last
 * part only when M is more than none), and its links at the right. `className` places it.
 */
export function PeriodHeader({
  title,
  years,
  events,
  mightFall,
  className,
  children,
}: {
  readonly title: ReactNode;
  readonly years: DateWords | null;
  /** The events drawn or listed as certain. */
  readonly events: number;
  /** The events that only might fall inside. */
  readonly mightFall: number;
  readonly className: string | undefined;
  /** The links: "Everyone's events", "Show all"; the list of everyone's events has none. */
  readonly children?: ReactNode;
}) {
  return (
    <header className={[styles.head, className].join(' ')}>
      <div className={styles.headText}>
        <h2 className={styles.periodName}>{title}</h2>
        <p className={styles.periodWhen}>
          <PeriodWords period={{ years, events }} />
          {mightFall === 0 ? null : ` · ${fillTemplate(text.mightFallHere, { count: mightFall })}`}
        </p>
      </div>
      {children === undefined ? null : <div className={styles.links}>{children}</div>}
    </header>
  );
}

/** A pill link of a period's header. */
export function HeaderLink({
  href,
  children,
}: {
  readonly href: string;
  readonly children: ReactNode;
}) {
  return (
    <Link href={href} className={styles.link}>
      {children}
    </Link>
  );
}

/** The links to the periods on either side of the one in view, under its rows; each is `null` at its end. */
export function PeriodNav({
  previous,
  next,
}: {
  readonly previous: PeriodLink | null;
  readonly next: PeriodLink | null;
}) {
  if (previous === null && next === null) {
    return null;
  }
  return (
    <nav className={styles.periods} aria-label={text.otherPeriods}>
      {previous === null ? null : (
        <Link href={previous.href} className={styles.previous}>
          {fillTemplate(text.previousPeriod, { name: previous.name })}
        </Link>
      )}
      {next === null ? null : (
        <Link href={next.href} className={styles.next}>
          {fillTemplate(text.nextPeriod, { name: next.name })}
        </Link>
      )}
    </nav>
  );
}
