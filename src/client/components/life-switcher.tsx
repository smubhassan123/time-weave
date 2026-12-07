'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';

import { hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DialogShell } from './dialog-shell';
import { LifeMeta } from './life-card';
import { visibleLives } from './life-filter';
import { LifeGlyph } from './life-glyph';
import type { LifeListItem } from './life-list';
import { LifeName } from './life-name';
import { STARTER_LIVES } from './life-picker';
import { LifeSearchBox } from './life-search-box';
import styles from './life-switcher.module.css';

const text = strings.reading.bar.switch;

/**
 * The life being read as a button that opens a list of the others (W2's life switcher): a search
 * box over every life of the release, each row opening that life from its start. It is the one
 * dialog of the public pages (`DialogShell`), so it opens, dims the page and closes as they do.
 */
export function LifeSwitcher({
  release,
  current,
  lives,
}: {
  readonly release: number;
  /** The life being read, as the button shows it. */
  readonly current: Pick<LifeListItem, 'id' | 'name' | 'arabic' | 'honorific'>;
  readonly lives: readonly LifeListItem[];
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const { shown } = visibleLives(
    lives.filter((life) => life.id !== current.id),
    query,
    STARTER_LIVES,
  );
  return (
    <>
      <button
        type="button"
        className={styles.button}
        onClick={() => {
          dialogRef.current?.showModal();
        }}
      >
        <LifeName name={current.name} arabic={current.arabic} honorific={current.honorific} />
        <span className="visually-hidden"> · {text.open}</span>
        <span className={styles.caret} aria-hidden="true">
          ▾
        </span>
      </button>
      <DialogShell dialogRef={dialogRef} title={text.title}>
        <div className={styles.body}>
          <LifeSearchBox
            label={strings.picker.searchLabel}
            placeholder={strings.picker.searchPlaceholder}
            value={query}
            onChange={setQuery}
          />
          {shown.length === 0 ? (
            <p role="status" className={styles.empty}>
              {text.empty}
            </p>
          ) : (
            <ul className={styles.rows}>
              {shown.map((life) => (
                <li key={life.id}>
                  <Link
                    href={hrefs.lifeReading(release, life.id)}
                    className={styles.row}
                    onClick={() => {
                      dialogRef.current?.close();
                    }}
                  >
                    <LifeGlyph id={life.id} name={life.name} arabic={life.arabic} />
                    <span className={styles.main}>
                      <span className={styles.name}>
                        <LifeName
                          name={life.name}
                          arabic={life.arabic}
                          honorific={life.honorific}
                        />
                      </span>
                      <LifeMeta lifespan={life.lifespan} events={life.events} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogShell>
    </>
  );
}
