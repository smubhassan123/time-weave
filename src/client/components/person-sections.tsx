import Link from 'next/link';

import type { DateWords } from '@/shared/calendar';
import { containsArabicScript } from '@/shared/conventions';
import { fillTemplate, plural } from '@/shared/helpers';
import { hrefs, weaveHref } from '@/shared/model';
import type { EntityType } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArabicText } from './arabic-text';
import { DateLabel } from './date-label';
import { EntityName } from './entity-name';
import { Honorific } from './honorific';
import { LifeGlyph } from './life-glyph';
import styles from './person-sections.module.css';

const text = strings.person;

type HonorificForms = Parameters<typeof Honorific>[0]['forms'];

export interface ChapterRow {
  readonly id: string;
  readonly title: string;
  readonly office: boolean;
  readonly when: DateWords | null;
  readonly events: number;
  readonly firstEventId: string | null;
}

/**
 * The phases and offices of a life in time order, each with the years and how many events lie
 * in it. A chapter with events opens the life's reading at its first one.
 */
export function PersonChapters({
  release,
  lifeId,
  chapters,
}: {
  release: number;
  lifeId: string;
  chapters: readonly ChapterRow[];
}) {
  if (chapters.length === 0) {
    return null;
  }
  return (
    <section className={styles.section} aria-labelledby="chapters-heading">
      <h2 id="chapters-heading" className={styles.title}>
        {text.chapters.heading}
      </h2>
      <ul className={styles.chapters}>
        {chapters.map((chapter) => {
          const content = (
            <>
              <span className={styles.chapterName}>
                {chapter.title}
                {chapter.office ? <span className={styles.tag}>{text.chapters.office}</span> : null}
              </span>
              <span className={styles.chapterWhen}>
                {chapter.when === null ? null : (
                  <DateLabel ah={chapter.when.ah} ce={chapter.when.ce} />
                )}
              </span>
              <span className={styles.count}>
                {chapter.events === 0
                  ? text.chapters.noEvents
                  : plural(chapter.events, text.chapters.events)}
              </span>
            </>
          );
          return (
            <li key={chapter.id}>
              {chapter.firstEventId === null ? (
                <div className={styles.chapter}>{content}</div>
              ) : (
                <Link
                  href={hrefs.lifeReading(release, lifeId, chapter.firstEventId)}
                  className={styles.chapter}
                >
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export interface SharedRow {
  readonly id: string;
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: HonorificForms | undefined;
  readonly entityType: EntityType;
  readonly honorificKey: string | null;
  readonly avatarKey: string | null;
  readonly shared: number;
}

/** The lives that shared the most events with this one, each a link to weave the two. */
export function PersonSharedMost({
  release,
  lifeId,
  others,
}: {
  release: number;
  lifeId: string;
  others: readonly SharedRow[];
}) {
  if (others.length === 0) {
    return null;
  }
  return (
    <section className={styles.section} aria-labelledby="shared-heading">
      <div className={styles.sharedHead}>
        <h2 id="shared-heading" className={styles.title}>
          {text.shared.heading}
        </h2>
        <span className={styles.hint}>{text.shared.hint}</span>
      </div>
      <ul className={styles.shared}>
        {others.map((other) => (
          <li key={other.id}>
            <Link
              href={weaveHref(release, { entities: [lifeId, other.id], mode: 'lanes' })}
              className={styles.sharedCard}
              aria-label={fillTemplate(text.shared.weaveLabel, { name: other.name })}
            >
              <span className={styles.sharedGlyph}>
                <LifeGlyph
                  id={other.id}
                  entityType={other.entityType}
                  honorificKey={other.honorificKey}
                  avatarKey={other.avatarKey}
                />
              </span>
              <span className={styles.sharedText}>
                <span className={styles.sharedName}>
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
                <span className={styles.sharedCount}>
                  {plural(other.shared, text.shared.count)}
                </span>
              </span>
              <span className={styles.weave}>{strings.person.weave.short}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The card that says some events have no date and leads to how they fit (W9, M11). */
export function PersonUndated({
  release,
  lifeId,
  total,
  named,
}: {
  release: number;
  lifeId: string;
  total: number;
  named: readonly { readonly id: string; readonly title: string }[];
}) {
  if (total === 0) {
    return null;
  }
  const more = total - named.length;
  return (
    <Link href={hrefs.undated(release, lifeId)} className={styles.undated}>
      <span className={styles.undatedHeading}>{plural(total, text.undated.heading)}</span>
      <span className={styles.undatedBody}>
        {named.map((event) => event.title).join(', ')}
        {more > 0 ? ` ${fillTemplate(text.undated.more, { count: more })}` : null}.{' '}
        {text.undated.body} <span className={styles.undatedLink}>{text.undated.link} ›</span>
      </span>
    </Link>
  );
}

/** The other forms of the name: aliases and the transliterated and English forms. */
export function PersonAlsoKnownAs({ names }: { names: readonly string[] }) {
  if (names.length === 0) {
    return null;
  }
  return (
    <section className={styles.aside} aria-labelledby="aka-heading">
      <h2 id="aka-heading" className={styles.asideTitle}>
        {text.names.alsoKnownAs}
      </h2>
      <p className={styles.names}>
        {names.map((name, index) => (
          <span key={name}>
            {index === 0 ? null : ' · '}
            {containsArabicScript(name) ? <ArabicText>{name}</ArabicText> : name}
          </span>
        ))}
      </p>
    </section>
  );
}

export interface PathRow {
  readonly id: string;
  readonly title: string;
  readonly steps: number;
}

/** The released reading paths that pass through the life. */
export function PersonPaths({ release, paths }: { release: number; paths: readonly PathRow[] }) {
  if (paths.length === 0) {
    return null;
  }
  return (
    <section className={styles.aside} aria-labelledby="paths-heading">
      <h2 id="paths-heading" className={styles.asideTitle}>
        {text.paths.heading}
      </h2>
      <ul className={styles.paths}>
        {paths.map((path) => (
          <li key={path.id}>
            <Link href={hrefs.path(release, path.id)} className={styles.path}>
              <span>{path.title}</span>
              <span className={styles.pathSteps}>{plural(path.steps, text.paths.steps)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
