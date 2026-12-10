import Link from 'next/link';

import type { DateWords } from '@/shared/calendar';
import { plural } from '@/shared/helpers';
import type { EntityType } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArabicText } from './arabic-text';
import { DateLabel } from './date-label';
import type { Honorific } from './honorific';
import styles from './life-card.module.css';
import { LifeGlyph } from './life-glyph';
import { LifeName } from './life-name';

export interface LifeCardProps {
  readonly href: string;
  readonly id: string;
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: Parameters<typeof Honorific>[0]['forms'] | undefined;
  /** With `honorificKey` and `avatarKey`, picks the avatar. */
  readonly entityType: EntityType;
  readonly honorificKey: string | null;
  readonly avatarKey: string | null;
  /** Shown on a card only, clamped to two lines (three on the featured card). */
  readonly summary?: string | null;
  readonly events: number;
  readonly lifespan: DateWords | null;
  /** The first card may be wider than the rest. */
  readonly feature?: boolean;
  /** A list row on every width, without the Arabic line or the summary (All lives). */
  readonly compact?: boolean;
  /** Called when the reader follows the link, for a card in a sheet that closes with it (weave v2's "+ Add a life"). */
  readonly onOpen?: () => void;
}

/** What a life's row says under its name: its years when they are known, and how many events it has. */
export function LifeMeta({ lifespan, events }: Pick<LifeCardProps, 'lifespan' | 'events'>) {
  return (
    <span className={styles.meta}>
      {lifespan === null ? null : (
        <>
          <DateLabel ah={lifespan.ah} ce={lifespan.ce} /> ·{' '}
        </>
      )}
      {plural(events, strings.home.start.events)}
    </span>
  );
}

/** A life (W1): a card on wide screens and a list row on narrow ones (M1), or always a row when `compact`. */
export function LifeCard({
  href,
  id,
  name,
  arabic,
  honorific,
  entityType,
  honorificKey,
  avatarKey,
  summary = null,
  events,
  lifespan,
  feature = false,
  compact = false,
  onOpen,
}: LifeCardProps) {
  const classes = [styles.card, compact ? '' : styles.tile, feature ? styles.feature : ''];
  return (
    <Link
      href={href}
      className={classes.join(' ')}
      {...(onOpen === undefined ? {} : { onClick: onOpen })}
    >
      <LifeGlyph
        id={id}
        entityType={entityType}
        honorificKey={honorificKey}
        avatarKey={avatarKey}
      />
      <span className={styles.main}>
        <span className={styles.name}>
          <LifeName name={name} arabic={arabic} honorific={honorific} />
        </span>
        {compact || arabic === undefined ? null : (
          <span className={styles.arabic}>
            <ArabicText>{arabic}</ArabicText>
          </span>
        )}
        <LifeMeta lifespan={lifespan} events={events} />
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
