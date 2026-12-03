'use client';

import Link from 'next/link';
import { useState } from 'react';

import { fillTemplate, plural } from '@/shared/helpers';
import { MAX_SELECTED_ENTITIES, hrefs } from '@/shared/model';
import type { displaySettingValues } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './compare-chooser.module.css';
import { EntityName } from './entity-name';
import { Honorific } from './honorific';

const text = strings.compare;

/** A life of the page: its names, and what ranks it (its part in the event, or events shared). */
export interface CompareLife {
  readonly id: string;
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: Record<(typeof displaySettingValues.honorific)[number], string> | undefined;
  readonly role: string | null;
  readonly shared: number | null;
}

export interface CompareChooserProps {
  readonly release: number;
  readonly inView: readonly CompareLife[];
  readonly event: { readonly id: string; readonly title: string } | null;
  readonly fromEvent: { readonly choices: readonly CompareLife[]; readonly more: number };
  readonly sharedMost: { readonly name: string; readonly choices: readonly CompareLife[] };
  readonly zoom: number | null;
}

/** The ids picked after the change: one more if `id` was not picked, one fewer if it was. */
export function togglePick(picked: readonly string[], id: string): string[] {
  return picked.includes(id) ? picked.filter((one) => one !== id) : [...picked, id];
}

/** Where "Weave N lives together" goes: the lives in view, then the picked, the cursor and zoom kept. */
export function weaveTogether(
  props: Pick<CompareChooserProps, 'release' | 'inView' | 'event' | 'zoom'>,
  picked: readonly string[],
): { href: string; count: number; full: boolean } {
  const entities = [...props.inView.map((life) => life.id), ...picked];
  return {
    href: hrefs.comparison(props.release, {
      entities,
      mode: 'lanes',
      ...(props.zoom === null ? {} : { zoom: props.zoom }),
      ...(props.event === null ? {} : { eventId: props.event.id }),
    }),
    count: entities.length,
    full: entities.length > MAX_SELECTED_ENTITIES,
  };
}

function Names({ life }: { life: CompareLife }) {
  return (
    <span className={styles.name}>
      <EntityName
        transliteration={life.name}
        {...(life.arabic === undefined ? {} : { arabic: life.arabic })}
      />
      {life.honorific === undefined ? null : (
        <>
          {' '}
          <Honorific forms={life.honorific} />
        </>
      )}
    </span>
  );
}

/** One life to switch on or off: a checkbox button, so the keyboard and a screen reader see its state. */
function Choice({
  life,
  on,
  onToggle,
  note,
  bar,
}: {
  life: CompareLife;
  on: boolean;
  onToggle: (id: string) => void;
  note: string | null;
  bar: number | null;
}) {
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={on}
        aria-label={fillTemplate(text.include, { name: life.name })}
        className={styles.choice}
        onClick={() => {
          onToggle(life.id);
        }}
      >
        <span className={styles.box} aria-hidden="true">
          {on ? '✓' : ''}
        </span>
        <span className={styles.main}>
          <Names life={life} />
          {note === null ? null : <span className={styles.note}>{note}</span>}
          {bar === null ? null : (
            <span className={styles.bar} aria-hidden="true">
              <span style={{ width: `${String(Math.round(bar * 100))}%` }} />
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

/**
 * "Compare with…" (M4, and the dialog of W3): who else to weave in, with a switch for each, and
 * the button that opens the weave with them. Nothing is picked at first, so the button is
 * waiting until the reader chooses.
 */
export function CompareChooser(props: CompareChooserProps) {
  const [picked, setPicked] = useState<readonly string[]>([]);
  const toggle = (id: string) => {
    setPicked((now) => togglePick(now, id));
  };
  const together = weaveTogether(props, picked);
  const [first] = props.inView;
  const most = Math.max(1, ...props.sharedMost.choices.map((life) => life.shared ?? 0));
  const ready = picked.length > 0 && !together.full;
  const cancel = hrefs.comparison(props.release, {
    entities: props.inView.map((life) => life.id),
    mode: 'lanes',
    ...(props.zoom === null ? {} : { zoom: props.zoom }),
    ...(props.event === null ? {} : { eventId: props.event.id }),
  });

  return (
    <div className={styles.page}>
      <h1>{fillTemplate(text.title, { name: first?.name ?? '' })}</h1>

      <section aria-labelledby="compare-in-view" className={styles.section}>
        <h2 id="compare-in-view">{text.inView}</h2>
        <ul className={styles.inView}>
          {props.inView.map((life) => (
            <li key={life.id} className={styles.chip}>
              <Names life={life} />
            </li>
          ))}
        </ul>
      </section>

      {props.event === null ? null : (
        <section aria-labelledby="compare-from-event" className={styles.section}>
          <h2 id="compare-from-event">{text.fromEvent}</h2>
          <p className={styles.eventTitle}>{props.event.title}</p>
          {props.fromEvent.choices.length === 0 ? (
            <p className={styles.empty}>{text.nobodyInEvent}</p>
          ) : (
            <ul className={styles.choices}>
              {props.fromEvent.choices.map((life) => (
                <Choice
                  key={life.id}
                  life={life}
                  on={picked.includes(life.id)}
                  onToggle={toggle}
                  note={life.role}
                  bar={null}
                />
              ))}
            </ul>
          )}
          {props.fromEvent.more > 0 ? (
            <p className={styles.empty}>{plural(props.fromEvent.more, text.moreInEvent)}</p>
          ) : null}
        </section>
      )}

      <section aria-labelledby="compare-shared" className={styles.section}>
        <h2 id="compare-shared">
          {fillTemplate(text.sharedMost, { name: props.sharedMost.name })}
        </h2>
        {props.sharedMost.choices.length === 0 ? (
          <p className={styles.empty}>
            {fillTemplate(text.nobodyShares, { name: props.sharedMost.name })}
          </p>
        ) : (
          <ul className={styles.choices}>
            {props.sharedMost.choices.map((life) => (
              <Choice
                key={life.id}
                life={life}
                on={picked.includes(life.id)}
                onToggle={toggle}
                note={life.shared === null ? null : plural(life.shared, text.sharedCount)}
                bar={(life.shared ?? 0) / most}
              />
            ))}
          </ul>
        )}
      </section>

      <footer className={styles.footer}>
        {props.event === null ? null : (
          <p className={styles.opens}>{fillTemplate(text.opensAt, { title: props.event.title })}</p>
        )}
        {together.full ? (
          <p role="alert" className={styles.empty}>
            {fillTemplate(text.full, { count: MAX_SELECTED_ENTITIES })}
          </p>
        ) : null}
        <div className={styles.actions}>
          <Link href={cancel} className={styles.cancel}>
            {text.cancel}
          </Link>
          {ready ? (
            <Link href={together.href} className={styles.go}>
              {plural(together.count, text.weave)}
            </Link>
          ) : (
            <button type="button" className={styles.go} disabled>
              {plural(together.count, text.weave)}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
