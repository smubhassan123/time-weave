'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { readMarks } from '@/client/reader/reader-cookie';
import type { DateWords } from '@/shared/calendar';
import { fillTemplate } from '@/shared/helpers';
import { groupByChapter, readCount, readStateOf, runsByChapter } from '@/shared/model';
import type { ContentsOrder, ReadingStep } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from './date-label';
import { DisplaySettingsButton } from './display-settings-button';
import { EntityName } from './entity-name';
import { Honorific } from './honorific';
import styles from './reading-chrome.module.css';

export interface ChromeRow extends ReadingStep {
  readonly title: string;
  readonly years: DateWords | null;
  /** Where the row opens. */
  readonly href: string;
}

export interface ChromeChapter {
  readonly id: string;
  readonly title: string;
  readonly years: DateWords | null;
  /** The chapter's own event page; a heading with none stays plain text. */
  readonly href?: string;
}

export interface ReadingChromeProps {
  /** The life's name, or the reading path's title. */
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: Parameters<typeof Honorific>[0]['forms'] | undefined;
  /** What the contents are called, for a screen reader. */
  readonly contentsLabel: string;
  /** What a reading path is about, under its progress. */
  readonly summary?: string | null | undefined;
  /** The order a life is in, and where the event being read is in each; only a life with a telling has it. */
  readonly order?: {
    readonly current: ContentsOrder;
    readonly hrefs: Readonly<Record<ContentsOrder, string>>;
  };
  readonly chapters: readonly ChromeChapter[];
  readonly items: readonly ChromeRow[];
  readonly unplaced: readonly ChromeRow[];
  readonly currentId: string;
  /** 1-based, in the order the reader is in. */
  readonly position: number;
  readonly previousHref: string | null;
  readonly nextHref: string | null;
}

const noSubscription = () => () => undefined;
const browserCookies = () => document.cookie;
const serverCookies = () => '';

const STATE_TEXT = {
  current: strings.reading.contents.current,
  read: strings.reading.contents.read,
  unread: strings.reading.contents.unread,
} as const;

function Arrow({
  href,
  label,
  children,
}: {
  href: string | null;
  label: string;
  children: string;
}) {
  return href === null ? (
    <span className={styles.arrow} aria-disabled="true">
      <span aria-hidden="true">{children}</span>
      <span className="visually-hidden">{label}</span>
    </span>
  ) : (
    <Link href={href} className={styles.arrow} aria-label={label}>
      {children}
    </Link>
  );
}

/**
 * The bar above a life or a reading path being read and its contents (W2, M2, M3): the name, the ‹ › buttons
 * and "x of N", the display settings, and the contents grouped into chapters with the reader's
 * read marks. On wide screens the contents are a rail; on narrow ones they open from the
 * "Contents · x / N" button as a sheet. Read marks come from the reader's own cookie in the
 * browser, so the server HTML, the same for everyone, shows none.
 */
export function ReadingChrome(props: ReadingChromeProps) {
  const { order, currentId, position } = props;
  const [openFor, setOpenFor] = useState<string | null>(null);
  // The sheet belongs to the event it was opened on, so turning the page closes it.
  const open = openFor === currentId;
  const rail = useRef<HTMLElement>(null);
  const cookies = useSyncExternalStore(noSubscription, browserCookies, serverCookies);
  const marks = readMarks(cookies);

  useEffect(() => {
    if (!open) {
      return;
    }
    // The sheet opens with the row being read in view, not at the top of a long list.
    rail.current?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: 'center' });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenFor(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const steps = [...props.items, ...props.unplaced];
  const total = steps.length;
  const chapters = new Map(props.chapters.map((chapter) => [chapter.id, chapter]));
  // The author's telling keeps its own sequence; time order reads as chapters.
  const groups =
    order?.current === 'telling'
      ? runsByChapter(props.items)
      : groupByChapter(props.items, [...chapters.keys()]);
  const text = strings.reading;

  const row = (step: ChromeRow) => {
    const state = readStateOf(step.id, currentId, marks);
    return (
      <li key={step.id}>
        <Link
          href={step.href}
          prefetch={false}
          className={styles.row}
          data-state={state}
          {...(state === 'current' ? { 'aria-current': 'step' as const } : {})}
        >
          <span className={styles.dot} aria-hidden="true" />
          <span className={styles.rowText}>
            <span className={styles.rowTitle}>{step.title}</span>
            {step.years === null ? null : (
              <span className={styles.rowDate}>
                <DateLabel {...step.years} />
              </span>
            )}
          </span>
          <span className="visually-hidden">{STATE_TEXT[state]}</span>
        </Link>
      </li>
    );
  };

  return (
    <>
      <header className={styles.bar}>
        <span className={styles.life}>
          <EntityName
            transliteration={props.name}
            {...(props.arabic === undefined ? {} : { arabic: props.arabic })}
          />
          {props.honorific === undefined ? null : (
            <>
              {' '}
              <Honorific forms={props.honorific} />
            </>
          )}
        </span>
        <div className={styles.turn} role="group" aria-label={text.bar.pageControls}>
          <Arrow href={props.previousHref} label={text.bar.previous}>
            ‹
          </Arrow>
          <span className={styles.position}>
            {fillTemplate(text.bar.position, { position, total })}
          </span>
          <Arrow href={props.nextHref} label={text.bar.next}>
            ›
          </Arrow>
        </div>
        <button
          type="button"
          className={styles.contentsButton}
          aria-expanded={open}
          aria-controls="reading-contents"
          onClick={() => {
            setOpenFor(open ? null : currentId);
          }}
        >
          {fillTemplate(text.contents.open, { position, total })}
        </button>
        <div className={styles.settings}>
          <DisplaySettingsButton>
            <span aria-hidden="true">{text.bar.settings}</span>
            <span className="visually-hidden">{text.bar.settingsLabel}</span>
          </DisplaySettingsButton>
        </div>
      </header>

      <nav
        id="reading-contents"
        ref={rail}
        className={[styles.rail, open ? styles.railOpen : ''].join(' ')}
        aria-label={props.contentsLabel}
      >
        <h2 className="visually-hidden">{props.contentsLabel}</h2>
        <div className={styles.railHead}>
          <span className={styles.progress}>
            {fillTemplate(text.contents.progress, {
              read: readCount(steps, currentId, marks),
              total,
            })}
          </span>
          <button
            type="button"
            className={styles.close}
            onClick={() => {
              setOpenFor(null);
            }}
          >
            {text.contents.close}
          </button>
        </div>
        {props.summary === undefined || props.summary === null ? null : (
          <p className={styles.summary}>{props.summary}</p>
        )}
        {order === undefined ? null : (
          <div className={styles.order} role="group" aria-label={text.contents.order}>
            {(['time', 'telling'] as const).map((choice) => (
              <Link
                key={choice}
                href={order.hrefs[choice]}
                className={styles.orderChoice}
                {...(choice === order.current ? { 'aria-current': 'true' as const } : {})}
              >
                {text.contents[choice]}
              </Link>
            ))}
          </div>
        )}
        <div className={styles.list}>
          {groups.map((run, index) => {
            const chapter = run.chapterId === null ? undefined : chapters.get(run.chapterId);
            const years = chapter?.years ?? null;
            // Events outside every chapter only need a label when the life has chapters.
            const heading =
              chapter?.title ?? (props.chapters.length > 0 ? text.contents.otherEvents : null);
            return (
              <section key={`${run.chapterId ?? 'none'}-${String(index)}`}>
                {heading === null ? null : (
                  <h3 className={styles.chapter}>
                    {chapter?.href === undefined ? (
                      heading
                    ) : (
                      <Link href={chapter.href} prefetch={false} className={styles.chapterLink}>
                        {heading}
                      </Link>
                    )}
                    {years === null ? null : (
                      <span className={styles.chapterYears}>
                        {' · '}
                        <DateLabel {...years} />
                      </span>
                    )}
                  </h3>
                )}
                <ul className={styles.rows}>{run.steps.map(row)}</ul>
              </section>
            );
          })}
          {props.unplaced.length === 0 ? null : (
            <section>
              <h3 className={styles.chapter}>{text.contents.undated}</h3>
              <ul className={styles.rows}>{props.unplaced.map(row)}</ul>
            </section>
          )}
        </div>
      </nav>
    </>
  );
}
