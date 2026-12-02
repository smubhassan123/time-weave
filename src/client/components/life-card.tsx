import Link from 'next/link';

import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import { ArabicText } from './arabic-text';
import { DateLabel } from './date-label';
import { EntityName } from './entity-name';
import { Honorific } from './honorific';
import styles from './life-card.module.css';

const TONES = 7;

/** The class of one of the seven thread pigments, the same for the same id every time. */
function toneOf(id: string): string {
  let sum = 0;
  for (const letter of id) {
    sum += letter.charCodeAt(0);
  }
  return styles[`tone${String((sum % TONES) + 1)}`] ?? '';
}

export interface LifeCardProps {
  readonly href: string;
  readonly id: string;
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: Parameters<typeof Honorific>[0]['forms'] | undefined;
  readonly summary: string | null;
  readonly events: number;
  readonly lifespan: { readonly ah: string; readonly ce: string } | null;
  /** The first card may be wider than the rest. */
  readonly feature?: boolean;
}

/** A life to start with (W1; a list row on narrow screens, M1). */
export function LifeCard({
  href,
  id,
  name,
  arabic,
  honorific,
  summary,
  events,
  lifespan,
  feature = false,
}: LifeCardProps) {
  const words = strings.home.start.events;
  const eventsLabel = fillTemplate(events === 1 ? words.one : words.other, { count: events });
  const glyph = Array.from(arabic ?? name)[0] ?? '';
  return (
    <Link href={href} className={[styles.card, feature ? styles.feature : ''].join(' ')}>
      <span className={[styles.glyph, toneOf(id)].join(' ')} aria-hidden="true">
        {arabic === undefined ? glyph : <ArabicText>{glyph}</ArabicText>}
      </span>
      <span className={styles.main}>
        <span className={styles.names}>
          <span className={styles.name}>
            <EntityName transliteration={name} {...(arabic === undefined ? {} : { arabic })} />
            {honorific === undefined ? null : (
              <>
                {' '}
                <Honorific forms={honorific} />
              </>
            )}
          </span>
          {arabic === undefined ? null : (
            <span className={styles.arabic}>
              <ArabicText>{arabic}</ArabicText>
            </span>
          )}
        </span>
        {summary === null ? null : <span className={styles.summary}>{summary}</span>}
        <span className={styles.meta}>
          {lifespan === null ? null : (
            <>
              <DateLabel ah={lifespan.ah} ce={lifespan.ce} /> ·{' '}
            </>
          )}
          {eventsLabel}
        </span>
      </span>
      <span className={styles.chevron} aria-hidden="true">
        ›
      </span>
    </Link>
  );
}
