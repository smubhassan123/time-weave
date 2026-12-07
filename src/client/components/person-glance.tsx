import type { DateWords } from '@/shared/calendar';
import { entityTypeConventions } from '@/shared/conventions';
import type { EntityType, GlanceRow } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from './date-label';
import styles from './person-glance.module.css';
import { DateSources } from './source-list';

const text = strings.person.glance;

export interface PersonGlanceProps {
  /** The kind of entity, which says how the start and end of its lifespan are worded. */
  readonly type: EntityType;
  readonly rows: readonly GlanceRow[];
  /** How long the life lasted in lunar and in solar years, as words; the reader's pick shows. */
  readonly lived: { readonly lunar: string; readonly solar: string } | null;
}

function When({ when }: { when: DateWords | null }) {
  return when === null ? (
    <span className={styles.unknown}>{text.unknown}</span>
  ) : (
    <DateLabel ah={when.ah} ce={when.ce} />
  );
}

/**
 * The year beside a row's mark: its years alone, in the order the rows run. A row whose words
 * already carry the date (born, died) hides it from a screen reader; a chapter's words do not.
 */
function Year({ years, hidden = false }: { years: DateWords | null; hidden?: boolean }) {
  return (
    <span className={styles.year} {...(hidden ? { 'aria-hidden': 'true' as const } : {})}>
      {years === null ? null : <DateLabel ah={years.ah} ce={years.ce} />}
    </span>
  );
}

function Row({ row, type }: { row: GlanceRow; type: EntityType }) {
  const { lifespan } = entityTypeConventions[type];
  switch (row.kind) {
    case 'born':
    case 'died':
      return (
        <li className={[styles.row, row.range ? styles.range : ''].join(' ')}>
          <Year years={row.years} hidden />
          <span className={styles.marker} aria-hidden="true" />
          <span className={styles.words}>
            <b className={styles.kind}>
              {strings.lifespanVerbs[lifespan[row.kind === 'born' ? 'start' : 'end'].key]}
            </b>{' '}
            <When when={row.when} />
            {row.range ? <span className="visually-hidden"> ({text.rangeLabel})</span> : null}
            {row.wordings.length === 0 ? null : (
              <span className={styles.wording}>
                <span className="visually-hidden">{strings.reading.dateWordingLabel} </span>
                {row.wordings.join(' · ')}
              </span>
            )}
            <DateSources sources={row.sources} />
          </span>
        </li>
      );
    case 'continues':
      return (
        <li className={styles.row}>
          <Year years={null} hidden />
          <span className={styles.marker} aria-hidden="true" />
          <span className={styles.words}>
            <b className={styles.kind}>{text.continues}</b>{' '}
            <span className={styles.unknown}>{text.continuesNote}</span>
          </span>
        </li>
      );
    case 'chapter':
    case 'office':
      return (
        <li className={[styles.row, styles.chapter].join(' ')}>
          <Year years={row.when} />
          <span className={styles.marker} aria-hidden="true" />
          <span className={styles.words}>
            {row.kind === 'office' ? <b className={styles.kind}>{row.title}</b> : row.title}
          </span>
        </li>
      );
    default:
      return null;
  }
}

/**
 * Life at a glance (W7, M9): born, the chapters and offices in time order, and died, or
 * "continues" for a life that goes on, with the years of each beside its mark. The years are in
 * the order of the rows, not spaced by how long each lasted. A date that is a range, not a day, is marked with a
 * dashed marker and said in words too. No date is invented: one the release lacks reads "Date
 * unknown".
 */
export function PersonGlance({ type, rows, lived }: PersonGlanceProps) {
  const hasRange = rows.some((row) => (row.kind === 'born' || row.kind === 'died') && row.range);
  return (
    <section className={styles.glance} aria-labelledby="glance-heading">
      <h2 id="glance-heading" className={styles.heading}>
        {text.heading}
      </h2>
      <ol className={styles.rows}>
        {rows.map((row, index) => (
          <Row key={`${row.kind}-${String(index)}`} row={row} type={type} />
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
