import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';

import { containsArabicScript, pageLookOf } from '@/shared/conventions';
import { assertNever, fillTemplate } from '@/shared/helpers';
import { EVERYONE, distinctSources, hrefs } from '@/shared/model';
import type {
  EventPassage,
  HowWeKnowClaim,
  PassageRelation,
  ParticipantEntity,
  ParticipationDetail,
  ReadingEvent,
  Source,
  SubEvent,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArabicText } from './arabic-text';
import { DateLabel } from './date-label';
import { EventCast } from './event-cast';
import { IsolatedText } from './isolated-text';
import { OrderTabs } from './order-tabs';
import { PersonName } from './person-name';
import { publicRoutes } from './public-routes';
import { readAsHref } from './read-as';
import type { EventPlace } from './read-as';
import styles from './reading-article.module.css';
import { RichText } from './rich-text';
import { SearchHighlight } from './search-highlight';
import { DateSources, SourceList } from './source-list';

interface Neighbour {
  readonly title: string;
  readonly href: string;
}

/** The events either side of the one being read, which the page turns to. */
export interface ReadingTurns {
  readonly previous: Neighbour | null;
  readonly next: Neighbour | null;
}

export interface ReadingArticleProps {
  readonly reading: ReadingEvent;
  readonly place: EventPlace;
  /** The line above the title: where the event is in the life being read. */
  readonly eyebrow: string | null;
  /** The ways to turn the page of a life or a path; the event's own page has none. */
  readonly turns: ReadingTurns | null;
  /** The author's note on a step of a reading path, as published HTML. */
  readonly note?: string | null | undefined;
  /** What a life being read puts first in the aside: where the event sits in the life, and who else was alive. */
  readonly asideLead?: ReactNode;
}

/** One list of sources in the aside, with its heading; nothing when there are none. */
export function SourcesSection({
  heading,
  sources,
  notAnchored,
}: {
  heading: string;
  sources: readonly Source[];
  notAnchored?: ReadonlySet<string>;
}) {
  if (sources.length === 0) {
    return null;
  }
  return (
    <section className={styles.asideSection} aria-label={heading}>
      <h2 className={styles.asideHeading}>{heading}</h2>
      <SourceList sources={sources} {...(notAnchored === undefined ? {} : { notAnchored })} />
    </section>
  );
}

function Claim({ claim }: { claim: HowWeKnowClaim }) {
  switch (claim.kind) {
    case 'date':
      return claim.dates === null ? (
        strings.reading.how.dateUndated
      ) : (
        <DateLabel ah={claim.dates.ah} ce={claim.dates.ce} />
      );
    case 'text':
      return claim.text;
    case 'age':
      return (
        <>
          <span className="age-lunar">{claim.age.lunar}</span>
          <span className="age-solar">{claim.age.solar}</span>
        </>
      );
    default:
      return assertNever(claim);
  }
}

/** The author's own wordings of the date, as the sources put it, under the date line. */
export function DateWordings({ wordings }: { wordings: readonly string[] }) {
  if (wordings.length === 0) {
    return null;
  }
  return (
    <p className={styles.dateWording}>
      <span className="visually-hidden">{strings.reading.dateWordingLabel} </span>
      {wordings.join(' · ')}
    </p>
  );
}

/** The numbered claims behind the dates, and what a part in the event says about a life. */
function HowWeKnow({ claims }: { claims: readonly HowWeKnowClaim[] }) {
  const words = strings.reading.how;
  return (
    <section id="how" className={styles.how} aria-labelledby="how-heading">
      <h2 id="how-heading" className={styles.howHeading}>
        {words.heading}
      </h2>
      <ol className={styles.claims}>
        {claims.map((claim, index) => (
          <li key={`${claim.kind}-${String(index)}`} className={styles.claim}>
            <span className={styles.claimNumber} aria-hidden="true">
              {index + 1}
            </span>
            <span className={styles.claimText}>
              <b>
                <Claim claim={claim} />
              </b>
              <br />
              <span className={styles.claimBasis}>{claim.basis}</span>
            </span>
          </li>
        ))}
      </ol>
      <Link href={publicRoutes.howDatesWork} className={styles.howLink}>
        {words.method}
      </Link>
    </section>
  );
}

/** Whose part leads: the life, a few of the cast, someone else, or everyone. The date never changes. */
function ReadAs({ reading, place }: { reading: ReadingEvent; place: EventPlace }) {
  const words = strings.reading.readAs;
  const choice = (key: string, href: string, label: ReactNode, current: boolean) => (
    <Link
      key={key}
      href={href}
      className={styles.choice}
      {...(current ? { 'aria-current': 'true' as const } : {})}
    >
      {label}
    </Link>
  );
  return (
    <div className={styles.readAs} role="group" aria-label={words.label}>
      <span className={styles.readAsLead}>{words.lead}</span>
      {reading.readAs.map((entity) =>
        choice(
          entity.id,
          readAsHref(place, reading.event.id, entity.id),
          <PersonName entity={entity} />,
          entity.id === reading.perspective?.id,
        ),
      )}
      {choice(
        'someone',
        hrefs.eventPeople(place.release, reading.event.id, place.lifeId ?? undefined),
        words.someoneElse,
        false,
      )}
      {choice(
        EVERYONE,
        readAsHref(place, reading.event.id, EVERYONE),
        words.everyone,
        reading.perspective === null,
      )}
    </div>
  );
}

/** Where a sub-event opens: the life's own reading of it when that life leads, else the event itself. */
function subEventHref(place: EventPlace, perspective: ParticipantEntity | null, sub: SubEvent) {
  const as = sub.takenPartIn && perspective !== null ? perspective.id : undefined;
  return place.lifeId !== null && as === place.lifeId
    ? (place.v2 === true ? hrefs.lifeReading : hrefs.lifeReadingV1)(
        place.release,
        place.lifeId,
        sub.id,
        place.order,
      )
    : hrefs.event(place.release, sub.id, as);
}

/** Events with a time of their own that the author placed inside this one (W8, M10). */
export function Within({ reading, place }: { reading: ReadingEvent; place: EventPlace }) {
  const words = strings.reading.within;
  if (reading.within.length === 0) {
    return null;
  }
  return (
    <section className={styles.within} aria-labelledby="within-heading">
      <h2 id="within-heading" className={styles.label}>
        {words.heading}
      </h2>
      <ul className={styles.withinList}>
        {reading.within.map((sub) => (
          <li key={sub.id}>
            <Link href={subEventHref(place, reading.perspective, sub)} className={styles.withinRow}>
              <span className={styles.withinText}>
                <span className={styles.withinTitle}>{sub.title}</span>
                <span className={styles.withinLine}>
                  {sub.years === null ? null : (
                    <>
                      <DateLabel {...sub.years} />
                      {' · '}
                    </>
                  )}
                  {sub.people.map((person, index) => (
                    <span key={person.id}>
                      {index === 0 ? '' : ', '}
                      <PersonName entity={person} />
                    </span>
                  ))}
                  {sub.participants > sub.people.length
                    ? ` ${fillTemplate(words.others, { count: sub.participants - sub.people.length })}`
                    : ''}
                  {' · '}
                  {fillTemplate(words.placed, { event: reading.event.title })}
                </span>
              </span>
              <span className={styles.withinOpen}>{words.open}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The event's PDF documents, each a link to the file; nothing when it has none. */
export function Documents({ reading }: { reading: ReadingEvent }) {
  const words = strings.reading.documents;
  const documents = reading.event.attachments.filter(
    (file) => file.mediaType === 'application/pdf',
  );
  if (documents.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="documents-heading" className={styles.documents}>
      <h2 id="documents-heading" className={styles.label}>
        {words.heading}
      </h2>
      <ul className={styles.documentList}>
        {documents.map((file) => (
          <li key={file.assetId}>
            <a href={hrefs.asset(reading.release, file.assetId)}>
              {file.caption ?? words.untitled}
            </a>{' '}
            <span className={styles.documentKind}>{words.kind}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The sections for the passages an event is tied to: revealed in it, said in it, or about it (M55). */
const PASSAGE_SECTIONS: readonly { relation: PassageRelation; heading: string }[] = [
  { relation: 'revealed_during', heading: strings.passages.onEvent.revealed },
  { relation: 'said_during', heading: strings.passages.onEvent.said },
  { relation: 'about', heading: strings.passages.onEvent.about },
];

/**
 * Each links to the passage's own page, in the order the release gives them (the Qur’an by ayah,
 * then hadith). `cards` is reader v2's look (M77): a tinted card with the reference above the
 * meaning, and "Open ›" at the far right.
 */
export function Passages({
  release,
  passages,
  cards = false,
}: {
  release: number;
  passages: readonly EventPassage[];
  cards?: boolean;
}) {
  const open = strings.passages.onEvent.open;
  return PASSAGE_SECTIONS.map(({ relation, heading }, index) => {
    const listed = passages.filter((passage) => passage.relation === relation);
    return listed.length === 0 ? null : (
      <section
        key={relation}
        className={cards ? [styles.within, styles.cards].join(' ') : styles.within}
        aria-labelledby={`passages-${String(index)}`}
      >
        <h2 id={`passages-${String(index)}`} className={styles.label}>
          {heading}
        </h2>
        <ul className={styles.withinList}>
          {listed.map((passage) => (
            <li key={passage.id}>
              <Link href={hrefs.passage(release, passage.id)} className={styles.withinRow}>
                <span className={styles.withinText}>
                  <span className={styles.withinTitle}>
                    <IsolatedText>{passage.reference}</IsolatedText>
                  </span>
                  <span className={styles.withinLine}>
                    <IsolatedText>{passage.translation}</IsolatedText>
                  </span>
                </span>
                <span className={styles.withinOpen}>{cards ? `${open} ›` : open}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );
  });
}

function Turn({
  neighbour,
  direction,
}: {
  neighbour: Neighbour | null;
  direction: 'previous' | 'next';
}) {
  if (neighbour === null) {
    return <span />;
  }
  const label = strings.reading.turn[direction];
  return (
    <Link
      href={neighbour.href}
      className={[styles.turn, direction === 'next' ? styles.turnNext : ''].join(' ')}
    >
      <span className={styles.turnLabel}>
        {direction === 'previous' ? `‹ ${label}` : `${label} ›`}
      </span>
      <span className={styles.turnTitle}>{neighbour.title}</span>
    </Link>
  );
}

/** ‹ Previous and Next › with the titles of the events either side. `plain` is reader v2's: one rule above, no boxes. */
export function Turns({ turns, plain = false }: { turns: ReadingTurns; plain?: boolean }) {
  return (
    <nav
      className={plain ? [styles.turns, styles.turnsPlain].join(' ') : styles.turns}
      aria-label={strings.reading.bar.pageControls}
    >
      <Turn neighbour={turns.previous} direction="previous" />
      <Turn neighbour={turns.next} direction="next" />
    </nav>
  );
}

/** Whether a part has anything to read besides its role: a headline or an account. */
export function partHasText(
  part: Pick<ParticipationDetail, 'headline' | 'narrativeHtml'>,
): boolean {
  return part.headline !== null || part.narrativeHtml !== null;
}

/**
 * One part of an event, led by its role: the headline, and the account. The author's preview of
 * an event read as someone draws parts with it too, so what is previewed is what is published.
 */
export function PartSection({ part, index, quiet = false, children }: PartProps) {
  return (
    <section
      className={quiet ? [styles.part, styles.partQuiet].join(' ') : styles.part}
      aria-labelledby={`part-${String(index)}`}
    >
      <div className={styles.partHead}>
        <h2 id={`part-${String(index)}`} className={styles.partHeading}>
          {fillTemplate(strings.reading.part.heading, { role: part.roleLabel })}
        </h2>
        {children}
      </div>
      {part.headline === null ? null : <p className={styles.partHeadline}>{part.headline}</p>}
      {part.narrativeHtml === null ? null : <RichText html={part.narrativeHtml} quiet={quiet} />}
    </section>
  );
}

interface PartProps {
  readonly part: Pick<ParticipationDetail, 'roleLabel' | 'headline' | 'narrativeHtml'>;
  readonly index: number;
  /** Reader v2's look (M77): small and faded under a thin rule, with no box. */
  readonly quiet?: boolean;
  readonly children?: ReactNode;
}

/**
 * The sources of an event: its parts' and its own (with the date's). A source is anchored once on
 * the page, in the part's list, then the event's if not already there.
 */
export function sourcesOf(reading: ReadingEvent) {
  const part = distinctSources(reading.parts.flatMap((each) => each.sources));
  return {
    part,
    event: distinctSources([...reading.event.sources, ...reading.dateSources]),
    notAnchored: new Set(part.map((source) => source.id)),
  };
}

/**
 * The title plate: the event's title and headline on its page look (plan 11.9). `plate` is reader
 * v2's (M77): sized as the board has it, with no Arabic title line.
 */
export function EventHero({ reading, plate = false }: { reading: ReadingEvent; plate?: boolean }) {
  const { event } = reading;
  // The look from an image draws the event's first image behind its title (plan 11.9).
  const lookImage =
    pageLookOf(event.look) === 'event_image'
      ? event.attachments.find((file) => file.mediaType.startsWith('image/'))
      : undefined;
  return (
    <header
      className={[
        styles.hero,
        lookImage === undefined ? '' : styles.heroImage,
        plate ? styles.plate : '',
      ].join(' ')}
      style={
        lookImage === undefined
          ? undefined
          : ({
              '--look-image': `url("${hrefs.asset(reading.release, lookImage.assetId)}")`,
            } as CSSProperties)
      }
    >
      {event.titleAr === null || plate ? null : (
        <span className={styles.heroArabic}>
          <ArabicText>{event.titleAr}</ArabicText>
        </span>
      )}
      <h1 className={styles.heroTitle}>
        <IsolatedText>{event.title}</IsolatedText>
      </h1>
      {event.summary === null ? null : (
        <p className={styles.heroSummary}>
          <IsolatedText>{event.summary}</IsolatedText>
        </p>
      )}
    </header>
  );
}

/** The chips under the title: the date, the age and the place; `children` follow them in the row. */
export function EventChips({ reading, children }: { reading: ReadingEvent; children?: ReactNode }) {
  const { event, dates, age } = reading;
  return (
    <div className={styles.meta}>
      <span className={styles.chip}>
        {dates === null ? strings.reading.undated : <DateLabel ah={dates.ah} ce={dates.ce} />}
      </span>
      {age === null ? null : (
        <span className={styles.chip}>
          <span className="age-lunar">{age.lunar}</span>
          <span className="age-solar">{age.solar}</span>
        </span>
      )}
      {event.place === null ? null : (
        <span className={styles.chip}>
          {event.place.name}
          {event.place.originalScriptName === null ? null : (
            <>
              {' '}
              {containsArabicScript(event.place.originalScriptName) ? (
                <ArabicText>{event.place.originalScriptName}</ArabicText>
              ) : (
                event.place.originalScriptName
              )}
            </>
          )}
        </span>
      )}
      {children}
    </div>
  );
}

/** The event's own story, the same whoever it is read as. */
export function EventStory({ html }: { html: string }) {
  return (
    <section aria-labelledby="event-heading" className={styles.story}>
      <h2 id="event-heading" className={styles.label}>
        {strings.reading.event.heading}
      </h2>
      <RichText html={html} dropCap />
    </section>
  );
}

/**
 * One event as an article (W2, M2, W8, M10): the author's note when it is a step of a reading
 * path, the part of whoever it is read as first, then the shared story, the claims behind the
 * date and the order against its neighbours, the sources of the part and of the event, and the
 * rest of the cast. The title, the dates, the story and the event's sources are the same whoever
 * it is read as. It renders as the three grid areas of the page: the article, the aside, and the
 * rest under the article.
 */
export function ReadingArticle({
  reading,
  place,
  eyebrow,
  turns,
  note,
  asideLead,
}: ReadingArticleProps) {
  const { event, parts, dateWordings, dateSources } = reading;
  const text = strings.reading;
  const switcher = <ReadAs reading={reading} place={place} />;
  const sources = sourcesOf(reading);
  // A part with neither a headline nor an account is left out, not shown as a lone role.
  const written = parts.filter(partHasText);
  return (
    <>
      <SearchHighlight />
      <article className={styles.article}>
        {eyebrow === null ? null : <span className={styles.eyebrow}>{eyebrow}</span>}
        <EventHero reading={reading} />

        <EventChips reading={reading}>
          <a href="#how" className={styles.howAnchor}>
            {text.howLink}
          </a>
        </EventChips>
        <DateWordings wordings={dateWordings} />
        <DateSources sources={dateSources} />

        {note === undefined || note === null ? null : (
          <section className={styles.note} aria-labelledby="note-heading">
            <h2 id="note-heading" className={styles.label}>
              {text.path.note}
            </h2>
            <RichText html={note} />
          </section>
        )}

        {written.length === 0
          ? switcher
          : written.map((part, index) => (
              <PartSection key={`${part.role}-${String(index)}`} part={part} index={index}>
                {index === 0 ? switcher : null}
              </PartSection>
            ))}

        <Within reading={reading} place={place} />

        {event.bodyHtml === null ? null : <EventStory html={event.bodyHtml} />}

        <Passages release={reading.release} passages={event.passages} />

        <Documents reading={reading} />
      </article>

      <aside className={styles.aside}>
        {asideLead}
        <HowWeKnow claims={reading.claims} />
        <OrderTabs eventTitle={event.title} comparisons={reading.comparisons} />
        <SourcesSection heading={text.sources.part} sources={sources.part} />
        <SourcesSection
          heading={text.sources.event}
          sources={sources.event}
          notAnchored={sources.notAnchored}
        />
      </aside>

      <div className={styles.more}>
        {reading.composition.people + reading.composition.groups === 0 ? null : (
          <EventCast
            place={place}
            event={{ id: event.id, title: event.title }}
            mode="reading"
            exclude={reading.perspective?.id ?? null}
            weaveWith={reading.perspective?.id ?? place.lifeId}
            life={null}
            composition={reading.composition}
            initial={reading.participants}
          />
        )}
        {turns === null ? null : (
          <>
            <Turns turns={turns} />
            <p className={styles.tip}>{text.turn.tip}</p>
          </>
        )}
      </div>
    </>
  );
}
