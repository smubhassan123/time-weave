'use client';

import Link from 'next/link';

import { fillTemplate, plural } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './compare-chooser.module.css';
import type { LifeListItem } from './life-list';
import { LifePicker, weaveTogether } from './life-picker';
import type { PickerRow, PickerSection } from './life-picker';

const text = strings.compare;

/** A life of the page: its names, and what ranks it (its part in the event, or events shared). */
export interface CompareLife {
  readonly id: string;
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: PickerRow['honorific'];
  readonly entityType: PickerRow['entityType'];
  readonly honorificKey: PickerRow['honorificKey'];
  readonly avatarKey: PickerRow['avatarKey'];
  readonly role: string | null;
  readonly shared: number | null;
}

export interface CompareChooserProps {
  readonly release: number;
  /** Every life of the release, for the search. */
  readonly lives: readonly LifeListItem[];
  readonly inView: readonly CompareLife[];
  /** The lives of `?with=`, picked before the page opened. */
  readonly picked: readonly string[];
  readonly event: { readonly id: string; readonly title: string } | null;
  readonly fromEvent: { readonly choices: readonly CompareLife[]; readonly more: number };
  readonly sharedMost: { readonly name: string; readonly choices: readonly CompareLife[] };
  readonly zoom: number | null;
}

/**
 * "Compare with…" (M4, and the dialog of W3): who else to weave in. It is the picker of lives
 * with Compare's own lists above the search results: who took part in the event the reader was
 * at, and who shared the most events with the first life in view.
 */
export function CompareChooser(props: CompareChooserProps) {
  const { release, event, fromEvent, sharedMost } = props;
  const [first] = props.inView;
  const inView = props.inView.map((life) => life.id);
  const view = {
    ...(props.zoom === null ? {} : { zoom: props.zoom }),
    ...(event === null ? {} : { eventId: event.id }),
  };
  const most = Math.max(1, ...sharedMost.choices.map((life) => life.shared ?? 0));

  const sections: PickerSection[] = [
    ...(event === null
      ? []
      : [
          {
            id: 'event',
            heading: text.fromEvent,
            context: event.title,
            rows: fromEvent.choices.map((life) => ({ ...life, note: life.role, bar: null })),
            empty: text.nobodyInEvent,
            ...(fromEvent.more > 0 && first !== undefined
              ? {
                  more: {
                    href: hrefs.eventPeople(release, event.id, first.id),
                    label: fillTemplate(text.allOthers, {
                      count: fromEvent.choices.length + fromEvent.more,
                      title: event.title,
                    }),
                  },
                }
              : {}),
          },
        ]),
    {
      id: 'shared',
      heading: fillTemplate(text.sharedMost, { name: sharedMost.name }),
      rows: sharedMost.choices.map((life) => ({
        ...life,
        note: life.shared === null ? null : plural(life.shared, text.sharedCount),
        bar: (life.shared ?? 0) / most,
      })),
      empty: fillTemplate(text.nobodyShares, { name: sharedMost.name }),
    },
  ];

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href={weaveTogether(release, inView, [], view).href} className={styles.cancel}>
          {text.cancel}
        </Link>
        <h1 className={styles.title}>{fillTemplate(text.title, { name: first?.name ?? '' })}</h1>
      </header>
      <LifePicker
        release={release}
        lives={props.lives}
        inView={inView}
        initialPicked={props.picked}
        sections={sections}
        view={view}
        addressOf={(picked) =>
          hrefs.compare(release, {
            entities: inView,
            picked,
            ...(event === null ? {} : { eventId: event.id }),
            ...(props.zoom === null ? {} : { zoom: props.zoom }),
          })
        }
        note={event === null ? null : fillTemplate(text.opensAt, { title: event.title })}
      />
    </div>
  );
}
