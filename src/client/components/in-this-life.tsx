'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { fillTemplate, plural } from '@/shared/helpers';
import { chapterGroups, firstEvents } from '@/shared/model';
import type { ContentsOrder } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from './date-label';
import styles from './in-this-life.module.css';
import type { ChromeChapter, ChromeRow } from './reading-chrome';
import { TurnArrow } from './turn-arrow';
import { WeaveIcon } from './weave-icon';

export interface InThisLifeProps {
  /** The life's name, for the weave button's label. */
  readonly lifeName: string;
  /** The weave of this life with the event in view. */
  readonly weaveHref: string;
  /** The order the life is read in, which decides how its events group into periods. */
  readonly order: ContentsOrder;
  readonly chapters: readonly ChromeChapter[];
  readonly items: readonly ChromeRow[];
  readonly unplaced: readonly ChromeRow[];
  readonly currentId: string;
  /** The event's place in the life's time order, and how many events the life has. */
  readonly position: number;
  readonly total: number;
  readonly previousHref: string | null;
  readonly nextHref: string | null;
}

/** One section of the list: a chapter's events (or a run of them in the telling), or the ones no chapter holds. */
interface Period {
  readonly key: string;
  /** `null` for a life with no chapters: its events are listed with no header to open or close. */
  readonly name: string | null;
  readonly years: ChromeChapter['years'];
  readonly steps: readonly ChromeRow[];
}

/** The list scrolls to put the event being read in the middle of its view. */
function scrollToCurrent(list: HTMLElement) {
  const row = list.querySelector('[aria-current="step"]');
  if (row === null) {
    return;
  }
  const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
  list.scrollTop += offset - (list.clientHeight - row.clientHeight) / 2;
}

/**
 * The "In this life" card at the top of reader v2's side column (M78): the weave button, ‹ N of M ›,
 * and the life's periods. Only the period holding the event being read starts open; each opens and
 * closes in place, and an open one lists its first events and "+ N more". The page gives the card
 * a `key` of the event, so a page turn starts it again with the new event's period open.
 */
export function InThisLife(props: InThisLifeProps) {
  const { currentId, order } = props;
  const text = strings.reading;
  // What the reader opened or closed, and the periods whose "+ N more" they pressed, by key.
  const [toggled, setToggled] = useState<Readonly<Record<string, boolean>>>({});
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (list.current !== null) {
      scrollToCurrent(list.current);
    }
  }, []);

  const chapters = new Map(props.chapters.map((chapter) => [chapter.id, chapter]));
  const periods: Period[] = [
    ...chapterGroups(order, props.items, [...chapters.keys()]).map((group, index) => {
      const chapter = group.chapterId === null ? undefined : chapters.get(group.chapterId);
      return {
        key: `${group.chapterId ?? 'none'}-${String(index)}`,
        name: chapter?.title ?? (props.chapters.length > 0 ? text.contents.otherEvents : null),
        years: chapter?.years ?? null,
        steps: group.steps,
      };
    }),
    ...(props.unplaced.length === 0
      ? []
      : [{ key: 'undated', name: text.contents.undated, years: null, steps: props.unplaced }]),
  ];

  const rows = (period: Period) => {
    const { shown, more } = firstEvents(period.steps, currentId);
    const open = expanded.has(period.key);
    return (
      <ul className={styles.rows}>
        {(open ? period.steps : shown).map((step) => (
          <li key={step.id} className={styles.row}>
            <span className={styles.year}>
              {step.years === null ? null : <DateLabel {...step.years} />}
            </span>
            <span className={styles.dot} aria-hidden="true" />
            <Link
              href={step.href}
              prefetch={false}
              className={styles.title}
              {...(step.id === currentId ? { 'aria-current': 'step' as const } : {})}
            >
              {step.title}
            </Link>
          </li>
        ))}
        {open || more.length === 0 ? null : (
          <li className={styles.moreRow}>
            <button
              type="button"
              className={styles.more}
              onClick={() => {
                setExpanded(new Set([...expanded, period.key]));
              }}
            >
              {fillTemplate(text.contents.more, { count: more.length })}
            </button>
          </li>
        )}
      </ul>
    );
  };

  const period = (section: Period) => {
    const holdsCurrent = section.steps.some((step) => step.id === currentId);
    if (section.name === null) {
      return <section key={section.key}>{rows(section)}</section>;
    }
    const open = toggled[section.key] ?? holdsCurrent;
    return (
      <section key={section.key} className={styles.period} data-current={holdsCurrent}>
        <button
          type="button"
          className={styles.header}
          aria-expanded={open}
          onClick={() => {
            setToggled({ ...toggled, [section.key]: !open });
          }}
        >
          <span className={styles.chevron} aria-hidden="true">
            {open ? '▾' : '▸'}
          </span>
          {section.name}
          <span className={styles.meta}>
            {section.years === null ? null : (
              <>
                {' · '}
                <DateLabel {...section.years} />
              </>
            )}
            {' · '}
            {plural(section.steps.length, text.v2.life.events)}
          </span>
        </button>
        {open ? rows(section) : null}
      </section>
    );
  };

  return (
    <section className={styles.card}>
      <div className={styles.top}>
        <div className={styles.lead}>
          <h2 className={styles.heading}>{text.v2.life.heading}</h2>
          <Link
            href={props.weaveHref}
            className={styles.weave}
            aria-label={fillTemplate(text.v2.life.weave, { life: props.lifeName })}
            title={text.v2.life.weaveTitle}
          >
            <WeaveIcon size={16} />
          </Link>
        </div>
        <div className={styles.turn} role="group" aria-label={text.bar.pageControls}>
          <TurnArrow href={props.previousHref} label={text.bar.previous} className={styles.arrow}>
            ‹
          </TurnArrow>
          <span className={styles.position}>
            {fillTemplate(text.bar.position, { position: props.position, total: props.total })}
          </span>
          <TurnArrow href={props.nextHref} label={text.bar.next} className={styles.arrow}>
            ›
          </TurnArrow>
        </div>
      </div>
      <div ref={list} className={styles.list}>
        {periods.map(period)}
      </div>
    </section>
  );
}
