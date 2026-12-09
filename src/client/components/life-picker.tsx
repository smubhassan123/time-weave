'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { ReactNode } from 'react';

import { fillTemplate, plural } from '@/shared/helpers';
import { MAX_SELECTED_ENTITIES, hrefs } from '@/shared/model';
import type { EntityType } from '@/shared/model';
import { strings } from '@/shared/strings';

import { LifeMeta } from './life-card';
import type { LifeCardProps } from './life-card';
import { visibleLives } from './life-filter';
import { LifeGlyph } from './life-glyph';
import type { LifeListItem } from './life-list';
import { LifeName } from './life-name';
import styles from './life-picker.module.css';
import { LifeSearchBox } from './life-search-box';

const text = strings.picker;

/** How many lives show before the reader types, when the page has no lists of its own. */
export const STARTER_LIVES = 8;

/** A life in one of the page's own lists: what it did, or the events it shares (with a bar for how many). */
export interface PickerRow {
  readonly id: string;
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: LifeCardProps['honorific'];
  readonly entityType: EntityType;
  readonly honorificKey: string | null;
  readonly avatarKey: string | null;
  readonly note: string | null;
  /** How long its bar is, from 0 to 1 of the longest; no bar when `null`. */
  readonly bar: number | null;
}

/** A list the page offers before the reader types (Compare's "In the event you were reading"). */
export interface PickerSection {
  readonly id: string;
  readonly heading: string;
  /** What the list is about, under its heading (the event). */
  readonly context?: string;
  readonly rows: readonly PickerRow[];
  readonly empty: string;
  /** Where the rest of the list is, when it is longer than shown. */
  readonly more?: { readonly href: string; readonly label: string };
}

/** Where the weave opens beyond its lives: the event the reader was at, and the zoom to keep. */
export interface WeaveView {
  readonly eventId?: string;
  readonly zoom?: number;
}

/** The ids picked after the change: one more if `id` was not picked, one fewer if it was. */
export function togglePick(picked: readonly string[], id: string): string[] {
  return picked.includes(id) ? picked.filter((one) => one !== id) : [...picked, id];
}

/** Where "Weave N lives together" goes: the lives in view, then the picked, the cursor and zoom kept. */
export function weaveTogether(
  release: number,
  inView: readonly string[],
  picked: readonly string[],
  view: WeaveView,
): { href: string; count: number; full: boolean } {
  const entities = [...inView, ...picked];
  return {
    href: hrefs.comparison(release, {
      entities,
      mode: 'lanes',
      ...(view.zoom === undefined ? {} : { zoom: view.zoom }),
      ...(view.eventId === undefined ? {} : { eventId: view.eventId }),
    }),
    count: entities.length,
    full: entities.length > MAX_SELECTED_ENTITIES,
  };
}

/** One life to switch on or off: a checkbox button, so the keyboard and a screen reader see its state. */
function PickRow({
  life,
  on,
  onToggle,
  children,
}: {
  life: Pick<
    PickerRow,
    'id' | 'name' | 'arabic' | 'honorific' | 'entityType' | 'honorificKey' | 'avatarKey'
  >;
  on: boolean;
  onToggle: (id: string) => void;
  children: ReactNode;
}) {
  return (
    <li className={styles.row}>
      <LifeGlyph
        id={life.id}
        entityType={life.entityType}
        honorificKey={life.honorificKey}
        avatarKey={life.avatarKey}
      />
      <span className={styles.main}>
        <span className={styles.name}>
          <LifeName name={life.name} arabic={life.arabic} honorific={life.honorific} />
        </span>
        {children}
      </span>
      <button
        type="button"
        role="checkbox"
        aria-checked={on}
        aria-label={fillTemplate(text.include, { name: life.name })}
        className={styles.toggle}
        onClick={() => {
          onToggle(life.id);
        }}
      >
        {on ? '✓' : '+'}
      </button>
    </li>
  );
}

export interface LifePickerProps {
  readonly release: number;
  /** Every life of the release. */
  readonly lives: readonly LifeListItem[];
  /** The lives already in the weave, which come first and are not offered again. */
  readonly inView?: readonly string[];
  readonly initialPicked: readonly string[];
  readonly sections?: readonly PickerSection[];
  readonly view?: WeaveView;
  /** The page's own address with these lives picked. */
  readonly addressOf: (picked: readonly string[]) => string;
  readonly note?: string | null;
}

/**
 * The picker of lives, shared by the Weaves page and "Compare with…" (M4, M63): a search box over
 * every life of the release (matched as search matches), chips for the lives chosen, the page's
 * own lists while the box is empty, and a docked button that opens the weave. The lives picked
 * are kept in the address (`addressOf`), so a link to the page shares them. Nothing is picked at
 * first on Compare, so the button waits until the reader chooses.
 */
export function LifePicker({
  release,
  lives,
  inView = [],
  initialPicked,
  sections = [],
  view = {},
  addressOf,
  note = null,
}: LifePickerProps) {
  const [picked, setPicked] = useState(initialPicked);
  const [query, setQuery] = useState('');
  const toggle = (id: string) => {
    const next = togglePick(picked, id);
    setPicked(next);
    // A pick starts the next search afresh, so two names are: type, pick, type, pick.
    if (next.length > picked.length) {
      setQuery('');
    }
    // Only the address changes: the page already has every life, so it is not asked for again.
    window.history.replaceState(window.history.state, '', addressOf(next));
  };
  const together = weaveTogether(release, inView, picked, view);
  const ready = picked.length > 0 && !together.full;
  const searching = query.trim() !== '';
  const offered = lives.filter((life) => !inView.includes(life.id));
  const { shown, total } = visibleLives(offered, query, STARTER_LIVES);
  const chip = (id: string) => lives.find((life) => life.id === id);

  return (
    <div className={styles.picker}>
      <LifeSearchBox
        label={text.searchLabel}
        placeholder={text.searchPlaceholder}
        value={query}
        onChange={setQuery}
      />
      <p role="status" className={styles.status}>
        {!searching
          ? null
          : shown.length === 0
            ? fillTemplate(text.noMatch, { query: query.trim() })
            : plural(total, text.matches)}
      </p>

      {inView.length === 0 && picked.length === 0 ? null : (
        <>
          {inView.length === 0 ? null : <p className={styles.context}>{text.inView}</p>}
          <ul className={styles.chips} aria-label={text.chosenLabel}>
            {[...inView, ...picked].map((id) => {
              const life = chip(id);
              return life === undefined ? null : (
                <li key={id} className={styles.chip}>
                  <LifeName name={life.name} arabic={life.arabic} honorific={life.honorific} />
                  {picked.includes(id) ? (
                    <button
                      type="button"
                      className={styles.remove}
                      aria-label={fillTemplate(text.remove, { name: life.name })}
                      onClick={() => {
                        toggle(id);
                      }}
                    >
                      ×
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {searching || sections.length === 0 ? (
        <div>
          {searching ? null : <h2 className={styles.heading}>{text.startWith}</h2>}
          <ul className={styles.rows}>
            {shown.map((life) => (
              <PickRow key={life.id} life={life} on={picked.includes(life.id)} onToggle={toggle}>
                <LifeMeta lifespan={life.lifespan} events={life.events} />
              </PickRow>
            ))}
          </ul>
        </div>
      ) : (
        sections.map((section) => (
          <section key={section.id} aria-labelledby={`picker-${section.id}`}>
            <h2 id={`picker-${section.id}`} className={styles.heading}>
              {section.heading}
            </h2>
            {section.context === undefined ? null : (
              <p className={styles.context}>{section.context}</p>
            )}
            {section.rows.length === 0 ? (
              <p className={styles.empty}>{section.empty}</p>
            ) : (
              <ul className={styles.rows}>
                {section.rows.map((row) => (
                  <PickRow key={row.id} life={row} on={picked.includes(row.id)} onToggle={toggle}>
                    {row.note === null && row.bar === null ? null : (
                      <span className={styles.detail}>
                        {row.bar === null ? null : (
                          <span className={styles.bar} aria-hidden="true">
                            <span style={{ width: `${String(Math.round(row.bar * 100))}%` }} />
                          </span>
                        )}
                        {row.note}
                      </span>
                    )}
                  </PickRow>
                ))}
              </ul>
            )}
            {section.more === undefined ? null : (
              <Link href={section.more.href} className={styles.more}>
                <span>{section.more.label}</span>
                <span aria-hidden="true">›</span>
              </Link>
            )}
          </section>
        ))
      )}

      <div className={[styles.dock, together.count === 0 ? styles.idle : ''].join(' ')}>
        {note === null ? null : <p className={styles.note}>{note}</p>}
        {together.full ? (
          <p role="alert" className={styles.note}>
            {fillTemplate(text.full, { count: MAX_SELECTED_ENTITIES })}
          </p>
        ) : null}
        {ready ? (
          <Link href={together.href} className={styles.go}>
            {plural(together.count, text.weave)}
          </Link>
        ) : (
          <button type="button" className={styles.go} disabled>
            {together.count === 0 ? text.pickFirst : plural(together.count, text.weave)}
          </button>
        )}
      </div>
    </div>
  );
}
