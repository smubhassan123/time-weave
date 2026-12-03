import type { DateWords } from '@/shared/calendar';
import type { GlanceRow } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from './date-label';
import styles from './person-glance.module.css';

const text = strings.person.glance;

export interface PersonGlanceProps {
  readonly rows: readonly GlanceRow[];
  /** How long the life lasted in lunar and in solar years, as words; the reader's pick shows. */
  readonly lived: { readonly lunar: string; readonly solar: string } | null;
}

const LABEL = { born: text.born, died: text.died, continues: text.continues } as const;

function When({ when }: { when: DateWords | null }) {
  return when === null ? (
    <span className={styles.unknown}>{text.unknown}</span>
  ) : (
    <DateLabel ah={when.ah} ce={when.ce} />
  );
}

function Row({ row }: { row: GlanceRow }) {
  switch (row.kind) {
    case 'born':
    case 'died':
      return (
        <li className={[styles.row, row.range ? styles.range : ''].join(' ')}>
          <span className={styles.marker} aria-hidden="true" />
          <span className={styles.words}>
            <b className={styles.kind}>{LABEL[row.kind]}</b> <When when={row.when} />
            {row.range ? <span className="visually-hidden"> ({text.rangeLabel})</span> : null}
          </span>
        </li>
      );
    case 'continues':
      return (
        <li className={styles.row}>
          <span className={styles.marker} aria-hidden="true" />
          <span className={styles.words}>
            <b className={styles.kind}>{LABEL.continues}</b>{' '}
            <span className={styles.unknown}>{text.continuesNote}</span>
          </span>
        </li>
      );
    case 'chapter':
    case 'office':
      return (
        <li className={[styles.row, styles.chapter].join(' ')}>
          <span className={styles.marker} aria-hidden="true" />
          <span className={styles.words}>
            {row.kind === 'office' ? <b className={styles.kind}>{row.title}</b> : row.title}{' '}
            {row.when === null ? null : <When when={row.when} />}
          </span>
        </li>
      );
    default:
      return null;
  }
}

/**
 * Life at a glance (W7, M9): born, the chapters and offices in time order, and died, or
 * "continues" for a life that goes on. A date that is a range, not a day, is marked with a
 * dashed marker and said in words too. No date is invented: one the release lacks reads "Date
 * unknown".
 */
export function PersonGlance({ rows, lived }: PersonGlanceProps) {
  const hasRange = rows.some((row) => (row.kind === 'born' || row.kind === 'died') && row.range);
  return (
    <section className={styles.glance} aria-labelledby="glance-heading">
      <h2 id="glance-heading" className={styles.heading}>
        {text.heading}
      </h2>
      <ol className={styles.rows}>
        {rows.map((row, index) => (
          <Row key={`${row.kind}-${String(index)}`} row={row} />
        ))}
      </ol>
      {lived === null ? null : (
        <p className={styles.note}>
          <span className="age-lunar">{lived.lunar}</span>
          <span className="age-solar">{lived.solar}</span>
        </p>
      )}
      {hasRange ? <p className={styles.note}>{text.rangeNote}</p> : null}
    </section>
  );
}
