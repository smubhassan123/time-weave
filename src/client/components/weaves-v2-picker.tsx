'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { ReactNode } from 'react';

import { searchWords, startsEveryWord } from '@/shared/editor';
import { fillTemplate, plural } from '@/shared/helpers';
import { MAX_SELECTED_ENTITIES, hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import { LifeMeta } from './life-card';
import { visibleLives } from './life-filter';
import { LifeGlyph } from './life-glyph';
import type { LifeListItem } from './life-list';
import { LifeName } from './life-name';
import { togglePick } from './life-picker';
import { LifeSearchBox } from './life-search-box';
import { PeriodWords } from './weaves-v2-period';
import type { PeriodOption } from './weaves-v2-period';
import styles from './weaves-v2-picker.module.css';

const text = strings.weavesV2;

/** A result to pick: a checkbox button, so the keyboard and a screen reader see its state. */
function PickToggle({
  name,
  on,
  disabled = false,
  onToggle,
}: {
  readonly name: string;
  readonly on: boolean;
  readonly disabled?: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={fillTemplate(text.include, { name })}
      disabled={disabled}
      className={styles.toggle}
      onClick={onToggle}
    >
      {on ? '✓' : '+'}
    </button>
  );
}

function RemoveButton({
  name,
  onRemove,
}: {
  readonly name: string;
  readonly onRemove: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.remove}
      aria-label={fillTemplate(strings.picker.remove, { name })}
      onClick={onRemove}
    >
      ×
    </button>
  );
}

/** One row of the picker, a result to pick or a pick: what leads it, its name, a line under it, and its button. */
function Row({
  lead,
  name,
  meta = null,
  action,
}: {
  readonly lead: ReactNode;
  readonly name: ReactNode;
  readonly meta?: ReactNode;
  readonly action: ReactNode;
}) {
  return (
    <li className={styles.row}>
      {lead}
      <span className={styles.main}>
        <span className={styles.name}>{name}</span>
        {meta === null ? null : <span className={styles.meta}>{meta}</span>}
      </span>
      {action}
    </li>
  );
}

function LifeRow({
  life,
  meta = null,
  action,
}: {
  readonly life: LifeListItem;
  readonly meta?: ReactNode;
  readonly action: ReactNode;
}) {
  return (
    <Row
      lead={
        <LifeGlyph
          id={life.id}
          entityType={life.entityType}
          honorificKey={life.honorificKey}
          avatarKey={life.avatarKey}
        />
      }
      name={<LifeName name={life.name} arabic={life.arabic} honorific={life.honorific} />}
      meta={meta}
      action={action}
    />
  );
}

function PeriodRow({
  period,
  action,
}: {
  readonly period: PeriodOption;
  readonly action: ReactNode;
}) {
  return (
    <Row
      lead={<span className={styles.mark} aria-hidden="true" />}
      name={period.name}
      meta={<PeriodWords period={period} />}
      action={action}
    />
  );
}

/**
 * The search, the picks and Show weave of weave v2's landing (M85, design 1c). The search finds
 * lives (matched as the M63 picker's is) and periods. A reader picks any number of lives and at
 * most one period (a second period replaces the first), and each pick is written to the address
 * with `replaceState`, so nothing is fetched for it: the address is what Show weave opens.
 * `release` is the pinned release, or `null` for the current one.
 */
export function WeavesV2Picker({
  release,
  lives,
  periods,
}: {
  readonly release: number | null;
  readonly lives: readonly LifeListItem[];
  readonly periods: readonly PeriodOption[];
}) {
  const [pickedLives, setPickedLives] = useState<readonly string[]>([]);
  const [pickedPeriod, setPickedPeriod] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const addressOf = (entities: readonly string[], period: string | null) =>
    hrefs.weavesV2(release, { entities, ...(period === null ? {} : { period }) });
  const remember = (entities: readonly string[], period: string | null) => {
    window.history.replaceState(window.history.state, '', addressOf(entities, period));
  };
  const toggleLife = (id: string) => {
    const next = togglePick(pickedLives, id);
    setPickedLives(next);
    // A pick starts the next search afresh, so two names are: type, pick, type, pick.
    if (next.length > pickedLives.length) {
      setQuery('');
    }
    remember(next, pickedPeriod);
  };
  const togglePeriod = (id: string) => {
    const next = pickedPeriod === id ? null : id;
    setPickedPeriod(next);
    if (next !== null) {
      setQuery('');
    }
    remember(pickedLives, next);
  };

  const words = searchWords(query);
  const foundLives = visibleLives(lives, query, 0).shown;
  const foundPeriods =
    words.length === 0 ? [] : periods.filter((one) => startsEveryWord(words, [one.name]));
  const found = foundLives.length + foundPeriods.length;
  const picked = pickedLives.flatMap((id) => lives.find((life) => life.id === id) ?? []);
  const period = periods.find((one) => one.id === pickedPeriod);
  const count = picked.length + (period === undefined ? 0 : 1);
  // A weave holds up to MAX lives, so Show weave works at exactly MAX and only more picks wait.
  const atMost = picked.length >= MAX_SELECTED_ENTITIES;
  const label = fillTemplate(text.show, { count });

  return (
    <div className={styles.picker}>
      <section className={styles.section} aria-labelledby="weaves-v2-people">
        <h2 id="weaves-v2-people" className={styles.heading}>
          {text.peopleHeading}
        </h2>
        <div className={styles.search}>
          <LifeSearchBox
            wide
            label={text.searchLabel}
            placeholder={fillTemplate(text.searchPlaceholder, { count: lives.length })}
            value={query}
            onChange={setQuery}
          />
          <div className={styles.dock} data-picked={count > 0}>
            {count > 0 ? (
              <Link
                href={addressOf(
                  picked.map((life) => life.id),
                  period?.id ?? null,
                )}
                className={styles.go}
              >
                {label}
              </Link>
            ) : (
              <button type="button" className={styles.go} disabled>
                {count === 0 ? text.pickFirst : label}
              </button>
            )}
          </div>
        </div>
        <p role="status" className={styles.status}>
          {words.length === 0
            ? null
            : found === 0
              ? fillTemplate(text.noMatch, { query: query.trim() })
              : plural(found, text.matches)}
        </p>
        {atMost ? (
          <p role="status" className={styles.status}>
            {fillTemplate(strings.picker.full, { count: MAX_SELECTED_ENTITIES })}
          </p>
        ) : null}
        {found === 0 ? null : (
          <ul className={styles.rows}>
            {foundPeriods.map((one) => (
              <PeriodRow
                key={one.id}
                period={one}
                action={
                  <PickToggle
                    name={one.name}
                    on={one.id === pickedPeriod}
                    onToggle={() => {
                      togglePeriod(one.id);
                    }}
                  />
                }
              />
            ))}
            {foundLives.map((one) => (
              <LifeRow
                key={one.id}
                life={one}
                meta={<LifeMeta lifespan={one.lifespan} events={one.events} />}
                action={
                  <PickToggle
                    name={one.name}
                    on={pickedLives.includes(one.id)}
                    disabled={atMost && !pickedLives.includes(one.id)}
                    onToggle={() => {
                      toggleLife(one.id);
                    }}
                  />
                }
              />
            ))}
          </ul>
        )}
      </section>

      {count === 0 ? null : (
        <section className={styles.section} aria-labelledby="weaves-v2-picked">
          <h2 id="weaves-v2-picked" className={styles.subheading}>
            {text.pickedHeading}
          </h2>
          <ul className={styles.rows}>
            {picked.map((one) => (
              <LifeRow
                key={one.id}
                life={one}
                action={
                  <RemoveButton
                    name={one.name}
                    onRemove={() => {
                      toggleLife(one.id);
                    }}
                  />
                }
              />
            ))}
            {period === undefined ? null : (
              <PeriodRow
                period={period}
                action={
                  <RemoveButton
                    name={period.name}
                    onRemove={() => {
                      togglePeriod(period.id);
                    }}
                  />
                }
              />
            )}
          </ul>
        </section>
      )}
    </div>
  );
}
