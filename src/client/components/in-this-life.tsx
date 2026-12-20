'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { fillTemplate, plural } from '@/shared/helpers';
import { chapterGroups, firstEvents } from '@/shared/model';
import type { ContentsOrder, HeadingKind } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from './date-label';
import styles from './in-this-life.module.css';
import type { ChromeHeading, ChromeRow } from './reading-chrome';
import { TurnArrow } from './turn-arrow';
import { WeaveIcon } from './weave-icon';

export interface InThisLifeProps {
  /** The life's name, for the weave button's label. */
  readonly lifeName: string;
  /** The weave of this life with the event in view. */
  readonly weaveHref: string;
  /** The order the life is read in, which decides how its events group into sections. */
  readonly order: ContentsOrder;
  /** What the sections are: chapters of the life, or periods of history for a life with none. */
  readonly kind: HeadingKind;
  readonly headings: readonly ChromeHeading[];
  readonly items: readonly ChromeRow[];
  readonly unplaced: readonly ChromeRow[];
  readonly currentId: string;
  /** The event's place in the life's time order, and how many events the life has. */
  readonly position: number;
  readonly total: number;
  readonly previousHref: string | null;
  readonly nextHref: string | null;
  /** Set where something else already names the card, as the sheet of the phone's reading bar does with its title. */
  readonly hideHeading?: boolean;
}

/** One section of the list: a heading's events (or a run of them in the telling), or the ones no heading holds. */
interface Section {
  readonly key: string;
  /** `null` for a life with no headings: its events are listed with no header to open or close. */
  readonly name: string | null;
  readonly years: ChromeHeading['years'];
  /** The period or periods a chapter is in. */
  readonly caption: string | null;
  readonly steps: readonly ChromeRow[];
}

/**
 * The list scrolls to put the event being read in the middle of its view. On a phone the list
 * does not scroll (the page or the sheet does), and setting `scrollTop` then does nothing.
 */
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
 * and the life's sections: its chapters, or the periods of history when it has none. Only the
 * section holding the event being read starts open; each opens and closes in place, and an open
 * one lists its first events and "+ N more". The page gives the card a `key` of the event, so a
 * page turn starts it again with the new event's section open.
 */
export function InThisLife(props: InThisLifeProps) {
  const { currentId, order, kind } = props;
  const text = strings.reading;
  // What the reader opened or closed, and the sections whose "+ N more" they pressed, by key.
  const [toggled, setToggled] = useState<Readonly<Record<string, boolean>>>({});
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (list.current !== null) {
      scrollToCurrent(list.current);
    }
  }, []);

  const headings = new Map(props.headings.map((heading) => [heading.id, heading]));
  const otherEvents = kind === 'period' ? text.contents.notInPeriod : text.contents.otherEvents;
  const sections: Section[] = [
    ...chapterGroups(order, props.items, [...headings.keys()], kind).map((group, index) => {
      const heading = group.headingId === null ? undefined : headings.get(group.headingId);
      return {
        key: `${group.headingId ?? 'none'}-${String(index)}`,
        name: heading?.title ?? (props.headings.length > 0 ? otherEvents : null),
        years: heading?.years ?? null,
        caption: heading?.caption ?? null,
        steps: group.steps,
      };
    }),
    ...(props.unplaced.length === 0
      ? []
      : [
          {
            key: 'undated',
            name: text.contents.undated,
            years: null,
            caption: null,
            steps: props.unplaced,
          },
        ]),
  ];

  const rows = (section: Section) => {
    const { shown, more } = firstEvents(section.steps, currentId);
    const open = expanded.has(section.key);
    return (
      <ul className={styles.rows}>
        {(open ? section.steps : shown).map((step) => (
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
                setExpanded(new Set([...expanded, section.key]));
              }}
            >
              {fillTemplate(text.contents.more, { count: more.length })}
            </button>
          </li>
        )}
      </ul>
    );
  };

  const sectionOf = (section: Section) => {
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
          <span className={styles.name}>{section.name}</span>
          <span className={styles.meta}>
            {/* On a phone the meta is its own line, so it has nothing to follow. */}
            <span className={styles.metaLead}>{' · '}</span>
            {section.years === null ? null : (
              <>
                <DateLabel {...section.years} />
                {' · '}
              </>
            )}
            {plural(section.steps.length, text.v2.life.events)}
          </span>
        </button>
        {section.caption === null ? null : <p className={styles.caption}>{section.caption}</p>}
        {open ? rows(section) : null}
      </section>
    );
  };

  return (
    <section className={styles.card}>
      <div className={styles.top}>
        <div className={styles.lead}>
          {props.hideHeading === true ? null : (
            <h2 className={styles.heading}>{text.v2.life.heading}</h2>
          )}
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
        {sections.map(sectionOf)}
      </div>
    </section>
  );
}
