import Link from 'next/link';

import type { DateWords } from '@/shared/calendar';
import { plural } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import { ArabicText } from './arabic-text';
import { DateLabel } from './date-label';
import { EntityName } from './entity-name';
import { Honorific } from './honorific';
import styles from './life-card.module.css';
import { LifeGlyph } from './life-glyph';

export interface LifeCardProps {
  readonly href: string;
  readonly id: string;
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: Parameters<typeof Honorific>[0]['forms'] | undefined;
  /** Shown on a card only, clamped to two lines (three on the featured card). */
  readonly summary?: string | null;
  readonly events: number;
  readonly lifespan: DateWords | null;
  /** The first card may be wider than the rest. */
  readonly feature?: boolean;
  /** A list row on every width, without the Arabic line or the summary (All lives). */
  readonly compact?: boolean;
}

/** A life (W1): a card on wide screens and a list row on narrow ones (M1), or always a row when `compact`. */
export function LifeCard({
  href,
  id,
  name,
  arabic,
  honorific,
  summary = null,
  events,
  lifespan,
  feature = false,
  compact = false,
}: LifeCardProps) {
  const eventsLabel = plural(events, strings.home.start.events);
  const classes = [styles.card, compact ? '' : styles.tile, feature ? styles.feature : ''];
  return (
    <Link href={href} className={classes.join(' ')}>
      <LifeGlyph id={id} name={name} arabic={arabic} />
      <span className={styles.main}>
        <span className={styles.name}>
          <EntityName transliteration={name} {...(arabic === undefined ? {} : { arabic })} />
          {honorific === undefined ? null : (
            <>
              {' '}
              <Honorific forms={honorific} />
            </>
          )}
        </span>
        {compact || arabic === undefined ? null : (
          <span className={styles.arabic}>
            <ArabicText>{arabic}</ArabicText>
          </span>
        )}
        <span className={styles.meta}>
          {lifespan === null ? null : (
            <>
              <DateLabel ah={lifespan.ah} ce={lifespan.ce} /> ·{' '}
            </>
          )}
          {eventsLabel}
        </span>
      </span>
      {compact || summary === null ? null : (
        <span className={[styles.summary, feature ? styles.summaryFeature : ''].join(' ')}>
          {summary}
        </span>
      )}
      <span className={styles.chevron} aria-hidden="true">
        ›
      </span>
    </Link>
  );
}
