import Link from 'next/link';

import { containsArabicScript } from '@/shared/conventions';
import { fillTemplate, plural } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import type { EventResponse, ParticipationDetail, Source } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArabicText } from './arabic-text';
import { DateLabel } from './date-label';
import { EntityName } from './entity-name';
import { Honorific } from './honorific';
import { publicRoutes } from './public-routes';
import styles from './reading-article.module.css';
import { RichText } from './rich-text';

interface Other {
  readonly id: string;
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: Parameters<typeof Honorific>[0]['forms'] | undefined;
  readonly role: string;
}

interface Neighbour {
  readonly title: string;
  readonly href: string;
}

export interface ReadingArticleProps {
  readonly release: number;
  readonly lifeId: string;
  readonly event: EventResponse['event'];
  readonly parts: readonly ParticipationDetail[];
  readonly dates: { readonly ah: string; readonly ce: string } | null;
  readonly age: { readonly lunar: string; readonly solar: string } | null;
  readonly datingRules: number;
  readonly others: { readonly total: number; readonly shown: readonly Other[] };
  /** The chapter the engine entails the event is in, if any. */
  readonly chapterTitle: string | null;
  readonly position: number;
  readonly total: number;
  readonly previous: Neighbour | null;
  readonly next: Neighbour | null;
}

/** An event's own sources and those of the life's parts in it, each once. */
function sourcesOf(event: ReadingArticleProps['event'], parts: readonly ParticipationDetail[]) {
  const all = [...event.sources, ...parts.flatMap((part) => part.sources)];
  return all.filter((source, index) => all.findIndex((other) => other.id === source.id) === index);
}

function SourceItem({ source }: { source: Source }) {
  const text = [source.author, source.title, source.locator].filter((part) => part !== null);
  const label = text.join(', ');
  return (
    <li className={styles.source}>
      <span className={styles.sourceKind}>{strings.reading.sources.kinds[source.kind]}</span>
      <span className={styles.sourceText}>
        {source.url === null ? (
          label
        ) : (
          <a href={source.url} rel="noreferrer noopener" target="_blank">
            {label}
          </a>
        )}
        {source.note === null ? null : <span className={styles.sourceNote}>{source.note}</span>}
      </span>
    </li>
  );
}

function HowWeKnow({
  timing,
  datingRules,
}: {
  timing: ReadingArticleProps['event']['timing'];
  datingRules: number;
}) {
  const words = strings.reading.how;
  const lead =
    timing.status === 'unbounded'
      ? words.undated
      : timing.basis === 'source'
        ? words.source
        : words.inferred;
  return (
    <section id="how" className={styles.asideSection} aria-labelledby="how-heading">
      <h2 id="how-heading" className={styles.asideHeading}>
        {words.heading}
      </h2>
      <p className={styles.how}>
        {lead} {datingRules === 0 ? null : plural(datingRules, words.rules)}
      </p>
      <Link href={publicRoutes.howDatesWork} className={styles.howLink}>
        {words.method}
      </Link>
    </section>
  );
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

/**
 * One event of a life as an article (W2, M2): the life's own part first, then the shared story,
 * the sources, and the others in the moment, with the ways to turn the page. It renders as the
 * three grid areas of the reading page: the article, the aside of how we know and the sources,
 * and the rest under the article.
 */
export function ReadingArticle(props: ReadingArticleProps) {
  const { event, parts, dates, age, others, release, lifeId } = props;
  const text = strings.reading;
  const sources = sourcesOf(event, parts);
  const eyebrow =
    props.chapterTitle === null
      ? fillTemplate(text.eyebrowNoChapter, { position: props.position, total: props.total })
      : fillTemplate(text.eyebrow, {
          chapter: props.chapterTitle,
          position: props.position,
          total: props.total,
        });
  return (
    <>
      <article className={styles.article}>
        <span className={styles.eyebrow}>{eyebrow}</span>
        <header className={styles.hero}>
          {event.titleAr === null ? null : (
            <span className={styles.heroArabic}>
              <ArabicText>{event.titleAr}</ArabicText>
            </span>
          )}
          <h1 className={styles.heroTitle}>{event.title}</h1>
          {event.summary === null ? null : <p className={styles.heroSummary}>{event.summary}</p>}
        </header>

        <div className={styles.meta}>
          <span className={styles.chip}>
            {dates === null ? text.undated : <DateLabel ah={dates.ah} ce={dates.ce} />}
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
          <a href="#how" className={styles.howAnchor}>
            {text.howLink}
          </a>
        </div>

        {parts.map((part, index) => (
          <section
            key={`${part.role}-${String(index)}`}
            className={styles.part}
            aria-labelledby={`part-${String(index)}`}
          >
            <h2 id={`part-${String(index)}`} className={styles.partHeading}>
              {fillTemplate(text.part.heading, { role: part.roleLabel })}
            </h2>
            {part.headline === null ? null : <p className={styles.partHeadline}>{part.headline}</p>}
            {part.narrativeHtml === null ? null : <RichText html={part.narrativeHtml} />}
          </section>
        ))}

        {event.bodyHtml === null ? null : (
          <section aria-labelledby="event-heading" className={styles.story}>
            <h2 id="event-heading" className={styles.label}>
              {text.event.heading}
            </h2>
            <RichText html={event.bodyHtml} dropCap />
          </section>
        )}
      </article>

      <aside className={styles.aside}>
        <HowWeKnow timing={event.timing} datingRules={props.datingRules} />
        {sources.length === 0 ? null : (
          <section className={styles.asideSection} aria-labelledby="sources-heading">
            <h2 id="sources-heading" className={styles.asideHeading}>
              {text.sources.heading}
            </h2>
            <ul className={styles.sources}>
              {sources.map((source) => (
                <SourceItem key={source.id} source={source} />
              ))}
            </ul>
          </section>
        )}
      </aside>

      <div className={styles.more}>
        {others.total === 0 ? null : (
          <section className={styles.others} aria-label={text.others.label}>
            <div className={styles.othersHead}>
              <span className={styles.othersTitle}>
                {plural(
                  others.total,
                  parts.length > 0 ? text.others.withPart : text.others.everyone,
                )}
              </span>
              <span className={styles.othersHint}>{text.others.hint}</span>
              <Link
                href={hrefs.compare(release, { entities: [lifeId], eventId: props.event.id })}
                className={styles.compare}
              >
                {text.others.compareWith}
              </Link>
            </div>
            <ul className={styles.people}>
              {others.shown.map((other) => (
                <li key={other.id} className={styles.person}>
                  <span className={styles.glyph} aria-hidden="true">
                    {other.arabic === undefined ? (
                      (Array.from(other.name)[0] ?? '')
                    ) : (
                      <ArabicText>{Array.from(other.arabic)[0] ?? ''}</ArabicText>
                    )}
                  </span>
                  <span className={styles.personText}>
                    <span className={styles.personName}>
                      <EntityName
                        transliteration={other.name}
                        {...(other.arabic === undefined ? {} : { arabic: other.arabic })}
                      />
                      {other.honorific === undefined ? null : (
                        <>
                          {' '}
                          <Honorific forms={other.honorific} />
                        </>
                      )}
                    </span>
                    <span className={styles.personRole}>{other.role}</span>
                  </span>
                  <Link
                    href={hrefs.comparison(release, {
                      entities: [lifeId, other.id],
                      mode: 'lanes',
                      eventId: props.event.id,
                    })}
                    className={styles.weave}
                    aria-label={fillTemplate(text.others.weaveInLabel, { name: other.name })}
                  >
                    {text.others.weaveIn}
                  </Link>
                </li>
              ))}
            </ul>
            {others.total > others.shown.length ? (
              <p className={styles.othersMore}>
                {fillTemplate(text.others.more, { count: others.total - others.shown.length })}
              </p>
            ) : null}
          </section>
        )}

        <nav className={styles.turns} aria-label={text.bar.pageControls}>
          <Turn neighbour={props.previous} direction="previous" />
          <Turn neighbour={props.next} direction="next" />
        </nav>
        <p className={styles.tip}>{text.turn.tip}</p>
      </div>
    </>
  );
}
