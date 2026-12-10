import Link from 'next/link';
import { Fragment } from 'react';
import type { ReactNode } from 'react';

import { fillTemplate, plural } from '@/shared/helpers';
import { hrefs, weaveV2Href } from '@/shared/model';
import type { ComparisonResponse, ComparisonState, WeaveBand } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from '../date-label';

import { PIGMENTS } from './layout';
import { listOfWeave } from './list-rows';
import type { ListRow, UndatedEvents } from './list-rows';
import { namesList } from './share-summary';
import styles from './weave-list.module.css';
import { Name } from './weave-names';
import type { WeaveLifeView } from './weave-names';
import { WeaveToolbar } from './weave-toolbar';

const text = strings.weave.list;

type ListLife = Pick<WeaveLifeView, 'id' | 'name' | 'arabic' | 'honorific'>;

export interface WeaveListProps {
  readonly release: number;
  /** "4 lives": the page's heading, in the toolbar. */
  readonly title: string;
  /** The Share button of the toolbar. */
  readonly share: ReactNode;
  readonly comparison: ComparisonResponse;
  /** The lives in lane order. */
  readonly lives: readonly ListLife[];
  readonly undated: UndatedEvents;
  readonly mode: ComparisonState['mode'];
  readonly sharedOnly: boolean;
  /** The bands of passages that are on, which the list does not draw but its links keep. */
  readonly bands: readonly WeaveBand[];
  /** The event the reader was at, which the table marks. */
  readonly currentEventId: string | null;
}

const pigmentClass = (lane: number) => styles[`p${String((lane % PIGMENTS) + 1)}`] ?? '';

function Row({
  row,
  release,
  lives,
  current,
}: {
  row: ListRow;
  release: number;
  lives: readonly ListLife[];
  current: boolean;
}) {
  return (
    <tr className={current ? styles.current : ''} {...(current ? { 'aria-current': 'true' } : {})}>
      <td className={styles.when}>
        {row.words === null ? text.undatedHeading : <DateLabel {...row.words} />}
        <span className={styles.dots} aria-hidden="true">
          {row.parts.map(({ laneIndex }) => (
            <span key={laneIndex} className={[styles.dot, pigmentClass(laneIndex)].join(' ')} />
          ))}
        </span>
      </td>
      <td>
        <Link href={hrefs.event(release, row.eventId)} className={styles.title}>
          {row.title}
        </Link>
        {row.notes.map((note) => (
          <div key={note} className={styles.note}>
            {note}
          </div>
        ))}
        {current ? <span className="visually-hidden">{strings.weave.current}</span> : null}
      </td>
      <td>
        <ul className={styles.parts}>
          {row.parts.map((part) => {
            const life = lives[part.laneIndex];
            return life === undefined ? null : (
              <li key={part.laneIndex}>
                <Name life={life} /> · {part.role}
                {part.headline === null ? '' : `: ${part.headline}`}
              </li>
            );
          })}
        </ul>
      </td>
    </tr>
  );
}

export interface WeaveListBodyProps {
  readonly release: number;
  readonly comparison: ComparisonResponse;
  /** The lives in lane order. */
  readonly lives: readonly ListLife[];
  readonly undated: UndatedEvents;
  readonly sharedOnly: boolean;
  /** The event the reader was at, which the table marks. */
  readonly currentEventId: string | null;
  /** The same list with the shared-moments filter turned the other way; `null` when the page's own menu has it. */
  readonly sharedToggleHref: string | null;
  /** Every event is listed, none left out for being crowded (weave v2, whose storyline draws them all). */
  readonly everyEvent?: boolean;
}

/**
 * The weave's list under a toolbar (W10, M12): the events of the lives in time order, each with
 * the date in the weave's own words and what each life did, and the events with no date listed
 * apart at the end. The page that holds it (the weave's list, weave v2's canvas state) draws its
 * own toolbar above it. Narrow screens stack each row.
 */
export function WeaveListBody({
  release,
  comparison,
  lives,
  undated,
  sharedOnly,
  currentEventId,
  sharedToggleHref,
  everyEvent = false,
}: WeaveListBodyProps) {
  const {
    sections,
    dated,
    undated: undatedCount,
  } = listOfWeave(comparison, undated, sharedOnly, everyEvent);
  const events = plural(dated + undatedCount, text.events);
  const lead = fillTemplate(undatedCount === 0 ? text.lead : text.leadUndated, {
    events,
    undated: fillTemplate(text.undated, { count: undatedCount }),
  });
  return (
    <div className={styles.body}>
      <div className={styles.controls}>
        <p className={styles.lead}>{lead}</p>
        {sharedToggleHref === null ? null : (
          <Link
            href={sharedToggleHref}
            className={styles.toggle}
            aria-current={sharedOnly ? 'true' : undefined}
          >
            {text.sharedOnly}
          </Link>
        )}
      </div>
      {sections.length === 0 ? (
        <p className={styles.empty}>{text.empty}</p>
      ) : (
        <div className={styles.wrap}>
          <table className={styles.table}>
            <caption className="visually-hidden">
              {fillTemplate(text.caption, { names: namesList(lives.map((life) => life.name)) })}
            </caption>
            <thead>
              <tr>
                <th scope="col">{text.columns.when}</th>
                <th scope="col">{text.columns.event}</th>
                <th scope="col">{text.columns.who}</th>
              </tr>
            </thead>
            <tbody>
              {sections.map((section) => {
                const heading = section.undated
                  ? text.undatedHeading
                  : (section.period?.title ??
                    (sections.some((other) => other.period !== null) ? text.noPeriod : null));
                return (
                  <Fragment key={section.rows[0]?.eventId}>
                    {heading === null ? null : (
                      <tr className={styles.section}>
                        <th colSpan={3} scope="colgroup">
                          {heading}
                          {section.period === null ? null : (
                            <span className={styles.sectionWhen}>
                              <DateLabel {...section.period.words} />
                            </span>
                          )}
                        </th>
                      </tr>
                    )}
                    {section.undated ? (
                      <tr>
                        <td colSpan={3} className={styles.undatedNote}>
                          {text.undatedNote}
                        </td>
                      </tr>
                    ) : null}
                    {section.rows.map((row) => (
                      <Row
                        key={row.eventId}
                        row={row}
                        release={release}
                        lives={lives}
                        current={row.eventId === currentEventId}
                      />
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/**
 * The weave as an accessible table (W10, M12): the events of the same lives in time order, each
 * with the date in the weave's own words and what each life did, and the events with no date
 * listed apart at the end. It is the weave's data, drawn another way: the lives, the shared
 * filter, and the event the reader was at are the weave's. Narrow screens stack each row.
 */
export function WeaveList({
  release,
  title,
  share,
  comparison,
  lives,
  undated,
  mode,
  sharedOnly,
  bands,
  currentEventId,
}: WeaveListProps) {
  const state = {
    entities: lives.map((life) => life.id),
    mode,
    bands,
    ...(currentEventId === null ? {} : { eventId: currentEventId }),
  };
  const withoutLife = (lifeId: string) =>
    lives.length < 2
      ? null
      : hrefs.comparison(release, {
          ...state,
          entities: state.entities.filter((id) => id !== lifeId),
          sharedOnly,
          view: 'list',
        });
  return (
    <section className={styles.list}>
      <WeaveToolbar
        title={title}
        lives={lives.map((life) => ({
          ...life,
          readHref: hrefs.lifeReading(release, life.id),
          removeHref: withoutLife(life.id),
        }))}
        addHref={hrefs.compare(release, {
          entities: state.entities,
          ...(currentEventId === null ? {} : { eventId: currentEventId }),
        })}
        current="list"
        weaveHref={hrefs.comparison(release, { ...state, sharedOnly })}
        listHref={hrefs.comparison(release, { ...state, sharedOnly, view: 'list' })}
        share={share}
        v2Href={weaveV2Href(release, { ...state, sharedOnly, view: 'list' })}
      />
      <WeaveListBody
        release={release}
        comparison={comparison}
        lives={lives}
        undated={undated}
        sharedOnly={sharedOnly}
        currentEventId={currentEventId}
        sharedToggleHref={hrefs.comparison(release, {
          ...state,
          sharedOnly: !sharedOnly,
          view: 'list',
        })}
      />
    </section>
  );
}
