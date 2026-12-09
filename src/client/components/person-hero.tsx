import Link from 'next/link';

import { containsArabicScript } from '@/shared/conventions';
import type { PersonNamePart } from '@/shared/conventions';
import { plural } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import type { EntityType } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArabicText } from './arabic-text';
import { EntityName } from './entity-name';
import { Honorific } from './honorific';
import { LifeGlyph } from './life-glyph';
import { PersonAbout } from './person-about';
import styles from './person-hero.module.css';

const text = strings.person;

export interface PersonHeroProps {
  readonly release: number;
  readonly id: string;
  readonly type: EntityType;
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: Parameters<typeof Honorific>[0]['forms'] | undefined;
  readonly honorificKey: string | null;
  readonly avatarKey: string | null;
  readonly summary: string | null;
  /** The About, as rendered; `null` when there is none, and then the page has no section. */
  readonly aboutHtml: string | null;
  readonly parts: readonly { readonly part: PersonNamePart; readonly value: string }[];
  /** The events to read in the life; none means there is nothing to begin reading at. */
  readonly events: number;
}

/**
 * The head of a person's page (W7, M9): who it is, the name in every form the release has,
 * the summary, and the two ways in: read the life, or weave it beside someone. They come before
 * the About, so a long one never pushes them down. On a phone the two buttons stay at the foot
 * of the screen.
 */
export function PersonHero({
  release,
  id,
  type,
  name,
  arabic,
  honorific,
  honorificKey,
  avatarKey,
  summary,
  aboutHtml,
  parts,
  events,
}: PersonHeroProps) {
  return (
    <>
      <header className={styles.head}>
        <span className={styles.glyph}>
          <LifeGlyph id={id} entityType={type} honorificKey={honorificKey} avatarKey={avatarKey} />
        </span>
        <div className={styles.titles}>
          <span className={styles.eyebrow}>{text.kinds[type]}</span>
          <h1 className={styles.name}>
            <EntityName transliteration={name} {...(arabic === undefined ? {} : { arabic })} />
            {honorific === undefined ? null : (
              <>
                {' '}
                <Honorific forms={honorific} />
              </>
            )}
          </h1>
          {arabic === undefined ? null : (
            <span className={styles.arabic}>
              <ArabicText>{arabic}</ArabicText>
            </span>
          )}
        </div>
      </header>

      {parts.length === 0 ? null : (
        <section aria-label={text.names.label}>
          <dl className={styles.parts}>
            {parts.map(({ part, value }) => (
              <div key={part} className={styles.part}>
                <dt className={styles.partLabel}>{text.names.parts[part]}</dt>
                <dd className={styles.partValue}>
                  {containsArabicScript(value) ? <ArabicText>{value}</ArabicText> : value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {summary === null ? null : <p className={styles.summary}>{summary}</p>}

      <nav className={styles.actions} aria-label={text.actionsLabel}>
        {events === 0 ? null : (
          <Link href={hrefs.lifeReading(release, id)} className={styles.read}>
            {plural(events, text.read)}
          </Link>
        )}
        <Link
          href={hrefs.comparison(release, { entities: [id], mode: 'lanes' })}
          className={styles.weave}
        >
          <span className={styles.weaveLong}>{text.weave.beside}</span>
          <span className={styles.weaveShort}>{text.weave.short}</span>
        </Link>
      </nav>

      {aboutHtml === null ? null : <PersonAbout html={aboutHtml} />}
    </>
  );
}
