'use client';

import Link from 'next/link';
import { useState } from 'react';

import { hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import { LifeMeta } from './life-card';
import { visibleLives } from './life-filter';
import { LifeGlyph } from './life-glyph';
import type { LifeListItem } from './life-list';
import { LifeName } from './life-name';
import { STARTER_LIVES } from './life-picker';
import { LifeSearchBox } from './life-search-box';
import styles from './life-switcher.module.css';
import { Sheet } from './sheet';

const text = strings.reading.bar.switch;

/**
 * The life being read as a button that opens a list of the others (W2's life switcher): a search
 * box over every life of the release, each row opening that life from its start. It is the `Sheet`
 * of the public pages, so it opens, dims the page and closes as they do. In reader v2's
 * breadcrumb (`v2`, M77) it is plain underlined text with a caret, and a life opens in v2.
 */
export function LifeSwitcher({
  release,
  current,
  lives,
  v2 = false,
}: {
  readonly release: number;
  /** The life being read, as the button shows it. */
  readonly current: Pick<LifeListItem, 'id' | 'name' | 'arabic' | 'honorific'>;
  readonly lives: readonly LifeListItem[];
  readonly v2?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const readingHref = v2 ? hrefs.lifeReadingV2 : hrefs.lifeReading;
  const { shown } = visibleLives(
    lives.filter((life) => life.id !== current.id),
    query,
    STARTER_LIVES,
  );
  return (
    <>
      <button
        type="button"
        className={v2 ? styles.crumb : styles.button}
        onClick={() => {
          setOpen(true);
        }}
      >
        {v2 ? (
          <span className={styles.crumbName}>
            <LifeName name={current.name} arabic={current.arabic} honorific={current.honorific} />
          </span>
        ) : (
          <LifeName name={current.name} arabic={current.arabic} honorific={current.honorific} />
        )}
        <span className="visually-hidden"> · {text.open}</span>
        <span className={styles.caret} aria-hidden="true">
          ▾
        </span>
      </button>
      <Sheet
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        title={text.title}
      >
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
                    href={readingHref(release, life.id)}
                    className={styles.row}
                    onClick={() => {
                      setOpen(false);
                    }}
                  >
                    <LifeGlyph
                      id={life.id}
                      entityType={life.entityType}
                      honorificKey={life.honorificKey}
                    />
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
      </Sheet>
    </>
  );
}
