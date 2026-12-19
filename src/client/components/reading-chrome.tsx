'use client';

import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

import { useMediaQuery } from '@/client/helpers/use-media-query';
import { readMarks } from '@/client/reader/reader-cookie';
import type { DateWords } from '@/shared/calendar';
import { fillTemplate } from '@/shared/helpers';
import { chapterGroups, foldRun, readCount, readStateOf } from '@/shared/model';
import type { ContentsOrder, HeadingKind, ReadingStep } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from './date-label';
import { DisplaySettingsButton } from './display-settings-button';
import { EntityName } from './entity-name';
import { Honorific } from './honorific';
import type { LifeListItem } from './life-list';
import { LifeSwitcher } from './life-switcher';
import { ProgressSlider } from './life-timeline';
import type { LifeTimelineProps } from './life-timeline';
import { publicRoutes } from './public-routes';
import styles from './reading-chrome.module.css';
import { Sheet } from './sheet';
import { SiyarMark } from './siyar-mark';
import { TurnArrow } from './turn-arrow';

export interface ChromeRow extends ReadingStep {
  readonly title: string;
  readonly years: DateWords | null;
  /** Where the row opens. */
  readonly href: string;
}

/** A heading of the contents: a chapter of the life, or a period of history. */
export interface ChromeHeading {
  readonly id: string;
  readonly title: string;
  readonly years: DateWords | null;
  /** The period or periods a chapter is in, in small text under its title; `null` for none. */
  readonly caption: string | null;
  /** The heading's own event page; a heading with none stays plain text. */
  readonly href?: string;
}

/** What only a life being read has in its bar: the switcher, Compare with someone, and the phone's slider (W2, M2). A reading path's bar has the rest. */
export interface ReadingLife {
  readonly release: number;
  readonly id: string;
  /** Every life of the release, for the switcher. */
  readonly lives: readonly LifeListItem[];
  /** Where "Compare with someone" opens, at the event being read. */
  readonly compareHref: string;
  /** Where the event sits in the life; `null` when the life has no events to place it among. */
  readonly timeline: LifeTimelineProps | null;
}

export interface ReadingChromeProps {
  /** The life's name, or the reading path's title. */
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: Parameters<typeof Honorific>[0]['forms'] | undefined;
  /** What the contents are called, for a screen reader. */
  readonly contentsLabel: string;
  /** Set for a life: its bar has the switcher, Compare with someone, and the slider. A reading path's has not. */
  readonly life?: ReadingLife;
  /** What a reading path is about, under its progress. */
  readonly summary?: string | null | undefined;
  /** The order a life is in, and where the event being read is in each; only a life with a telling has it. */
  readonly order?: {
    readonly current: ContentsOrder;
    readonly hrefs: Readonly<Record<ContentsOrder, string>>;
  };
  /** What the events are grouped under: chapters, or periods of history for a life with none. */
  readonly kind: HeadingKind;
  readonly headings: readonly ChromeHeading[];
  readonly items: readonly ChromeRow[];
  readonly unplaced: readonly ChromeRow[];
  readonly currentId: string;
  /** 1-based, in the order the reader is in. */
  readonly position: number;
  readonly previousHref: string | null;
  readonly nextHref: string | null;
}

/** Narrower than the rail's 900px the contents are a `Sheet`, opened by the Contents button. */
const CONTENTS_ID = 'reading-contents';
const SHEET_QUERY = '(max-width: 899px)';

const noSubscription = () => () => undefined;
const browserCookies = () => document.cookie;
const serverCookies = () => '';

const STATE_TEXT = {
  current: strings.reading.contents.current,
  read: strings.reading.contents.read,
  unread: strings.reading.contents.unread,
} as const;

/**
 * The bar above a life or a reading path being read and its contents (W2, M2, M3, M69): the name,
 * the ‹ › buttons and "x of N", the display settings, and the contents grouped into chapters with
 * the reader's read marks. On a phone the bar is a compact one with a ⋯ menu and ‹ Contents ›
 * below. On wide screens the contents are a rail; on narrower ones they open from the
 * "Contents · x / N" button as a `Sheet`. Read marks come from the reader's own cookie in the
 * browser, so the server HTML, the same for everyone, shows none.
 */
export function ReadingChrome(props: ReadingChromeProps) {
  const { order, currentId, position } = props;
  const [openFor, setOpenFor] = useState<string | null>(null);
  // The folds the reader opened, by the first event each holds.
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set());
  // The sheet belongs to the event it was opened on, so turning the page closes it.
  const open = openFor === currentId;
  const [menuOpen, setMenuOpen] = useState(false);
  const asSheet = useMediaQuery(SHEET_QUERY);
  const cookies = useSyncExternalStore(noSubscription, browserCookies, serverCookies);
  const marks = readMarks(cookies);

  useEffect(() => {
    if (!open) {
      return;
    }
    // The sheet opens with the row being read in view, not at the top of a long list.
    document
      .getElementById(CONTENTS_ID)
      ?.querySelector('[aria-current="step"]')
      ?.scrollIntoView({ block: 'center' });
  }, [open]);

  const steps = [...props.items, ...props.unplaced];
  const total = steps.length;
  const headings = new Map(props.headings.map((heading) => [heading.id, heading]));
  // The author's telling keeps its own sequence; time order reads as headings.
  const groups = chapterGroups(order?.current, props.items, [...headings.keys()], props.kind);
  const text = strings.reading;
  const otherEvents =
    props.kind === 'period' ? text.contents.notInPeriod : text.contents.otherEvents;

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

  // A long chapter lists a few events, then "+ N more read" and "+ N more", each a button that opens it.
  const rows = (list: readonly ChromeRow[]) =>
    foldRun(list, currentId, marks).flatMap((entry) => {
      if (entry.kind === 'row') {
        return [row(entry.step)];
      }
      const key = `${entry.folds}-${entry.key}`;
      if (unfolded.has(key)) {
        return entry.steps.map(row);
      }
      return [
        <li key={key}>
          <button
            type="button"
            className={styles.fold}
            onClick={() => {
              setUnfolded(new Set([...unfolded, key]));
            }}
          >
            {fillTemplate(entry.folds === 'read' ? text.contents.moreRead : text.contents.more, {
              count: entry.steps.length,
            })}
          </button>
        </li>,
      ];
    });

  const toggleContents = () => {
    setOpenFor(open ? null : currentId);
  };
  const turn = (
    <>
      <TurnArrow href={props.previousHref} label={text.bar.previous} className={styles.arrow}>
        ‹
      </TurnArrow>
      <span className={styles.position}>
        {fillTemplate(text.bar.position, { position, total })}
      </span>
      <TurnArrow href={props.nextHref} label={text.bar.next} className={styles.arrow}>
        ›
      </TurnArrow>
    </>
  );
  const contentsButton = (className: string | undefined) => (
    <button
      type="button"
      className={className}
      aria-expanded={open}
      aria-controls={CONTENTS_ID}
      onClick={toggleContents}
    >
      {fillTemplate(text.contents.open, { position, total })}
    </button>
  );
  const settings = (children: ReactNode) => (
    <DisplaySettingsButton>{children}</DisplaySettingsButton>
  );
  const name = (
    <>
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
    </>
  );
  const { life } = props;

  const progress = (
    <span className={styles.progress}>
      {fillTemplate(text.contents.progress, { read: readCount(steps, currentId, marks), total })}
    </span>
  );
  const listing = (
    <>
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
          const found = run.headingId === null ? undefined : headings.get(run.headingId);
          const years = found?.years ?? null;
          const caption = found?.caption ?? null;
          // Events outside every heading only need a label when the life has headings.
          const title = found?.title ?? (props.headings.length > 0 ? otherEvents : null);
          return (
            <section key={`${run.headingId ?? 'none'}-${String(index)}`}>
              {title === null ? null : (
                <h3 className={styles.chapter}>
                  {found?.href === undefined ? (
                    title
                  ) : (
                    <Link href={found.href} prefetch={false} className={styles.chapterLink}>
                      {title}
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
              {caption === null ? null : <p className={styles.caption}>{caption}</p>}
              <ul className={styles.rows}>{rows(run.steps)}</ul>
            </section>
          );
        })}
        {props.unplaced.length === 0 ? null : (
          <section>
            <h3 className={styles.chapter}>{text.contents.undated}</h3>
            <ul className={styles.rows}>{rows(props.unplaced)}</ul>
          </section>
        )}
      </div>
    </>
  );

  return (
    <>
      <header className={[styles.bar, styles.lifeBar].join(' ')}>
        <div className={styles.web}>
          {life === undefined ? null : (
            <Link href={publicRoutes.home} className={styles.home} aria-label={strings.nav.home}>
              <SiyarMark />
            </Link>
          )}
          <span className={styles.life}>
            {life === undefined ? (
              name
            ) : (
              <LifeSwitcher
                release={life.release}
                current={{
                  id: life.id,
                  name: props.name,
                  arabic: props.arabic,
                  honorific: props.honorific,
                }}
                lives={life.lives}
              />
            )}
          </span>
          <div className={styles.turn} role="group" aria-label={text.bar.pageControls}>
            {turn}
          </div>
          {contentsButton(styles.contentsButton)}
          {life === undefined ? null : (
            <Link href={life.compareHref} className={styles.compare}>
              {text.bar.compare}
            </Link>
          )}
          <div className={styles.settings}>
            {settings(
              <>
                <span aria-hidden="true">{text.bar.settings}</span>
                <span className="visually-hidden">{text.bar.settingsLabel}</span>
              </>,
            )}
          </div>
        </div>
        <div className={styles.phone}>
          <Link href={publicRoutes.home} className={styles.back} aria-label={strings.nav.home}>
            ‹
          </Link>
          <span className={styles.phoneName}>{name}</span>
          {life === undefined ? null : (
            <Link href={life.compareHref} className={styles.compareShort}>
              {text.bar.compareShort}
            </Link>
          )}
          <button
            type="button"
            className={styles.menuButton}
            aria-label={text.bar.menuLabel}
            aria-haspopup="dialog"
            onClick={() => {
              setMenuOpen(true);
            }}
          >
            <span aria-hidden="true">⋯</span>
          </button>
          <Sheet
            open={menuOpen}
            onClose={() => {
              setMenuOpen(false);
            }}
            title={text.bar.menuLabel}
          >
            <div className={styles.actions}>{settings(text.bar.settingsLabel)}</div>
          </Sheet>
        </div>
        {life === undefined || life.timeline === null ? null : (
          <div className={styles.phoneSlider}>
            <ProgressSlider {...life.timeline} />
          </div>
        )}
      </header>

      <nav className={styles.bottom} aria-label={text.bar.controls}>
        <TurnArrow
          href={props.previousHref}
          label={text.bar.previous}
          className={styles.bottomArrow}
        >
          ‹
        </TurnArrow>
        {contentsButton(styles.bottomContents)}
        <TurnArrow href={props.nextHref} label={text.bar.next} className={styles.bottomNext}>
          ›
        </TurnArrow>
      </nav>

      {asSheet ? (
        <Sheet
          id={CONTENTS_ID}
          open={open}
          onClose={() => {
            setOpenFor(null);
          }}
          title={props.contentsLabel}
        >
          {progress}
          {listing}
        </Sheet>
      ) : (
        <nav id={CONTENTS_ID} className={styles.rail} aria-label={props.contentsLabel}>
          <h2 className="visually-hidden">{props.contentsLabel}</h2>
          {progress}
          {listing}
        </nav>
      )}
    </>
  );
}
