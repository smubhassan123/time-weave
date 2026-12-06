import Link from 'next/link';

import { fillTemplate } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import type { PassageView } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from './date-label';
import { IsolatedText } from './isolated-text';
import styles from './passage-when.module.css';

const text = strings.passages;

/**
 * When a passage was revealed or said, from where it is tied: each event with how and when
 * (in time order, as the page was given them), or the phase it is placed in, or a plain
 * "not yet placed". An event with no date says it has none: a passage never gets a date of its
 * own, and an event is never given one it does not have.
 */
export function PassageWhen({
  release,
  passage,
  showNotes = false,
}: {
  release: number;
  passage: PassageView;
  /** The note of each link ("the verse about the ditch"), which a list leaves out. */
  showNotes?: boolean;
}) {
  if (passage.events.length > 0) {
    return (
      <ul className={styles.when}>
        {passage.events.map(({ relation, note, event, dates }) => (
          <li key={`${event.id}:${relation}`} className={styles.event}>
            <span className={styles.line}>
              <span className={styles.relation}>{text.relations[relation]}</span>
              <Link href={hrefs.event(release, event.id)}>
                <IsolatedText>{event.title}</IsolatedText>
              </Link>
              <span className={styles.date}>
                {dates === null ? text.undated : <DateLabel ah={dates.ah} ce={dates.ce} />}
              </span>
            </span>
            {showNotes && note !== null ? (
              <span className={styles.linkNote}>
                <IsolatedText>{note}</IsolatedText>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    );
  }
  if (passage.era === null) {
    return <p className={styles.era}>{text.notPlaced}</p>;
  }
  const sentence = fillTemplate(text.era[passage.kind], { era: passage.era.name });
  return (
    <p className={styles.era}>
      {passage.era.event === null ? (
        sentence
      ) : (
        <Link href={hrefs.event(release, passage.era.event.id)}>{sentence}</Link>
      )}
    </p>
  );
}
