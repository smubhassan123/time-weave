'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { fillTemplate, plural } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import type { EntityType } from '@/shared/model';
import { strings } from '@/shared/strings';

import { LifeCard } from './life-card';
import type { LifeCardProps } from './life-card';
import { LIVES_PER_PAGE, visibleLives } from './life-filter';
import type { FilterableLife } from './life-filter';
import styles from './life-list.module.css';
import { LifeTabs } from './life-tabs';

export interface LifeListItem extends FilterableLife, Omit<LifeCardProps, 'href' | 'summary'> {}

export interface LifeListTab {
  readonly type: EntityType;
  readonly lives: readonly LifeListItem[];
}

/** A button that reveals more rows, and does so by itself when the reader scrolls it into view. */
function ShowMore({ rows, onMore }: { readonly rows: number; readonly onMore: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const target = button.current;
    if (target === null) {
      return undefined;
    }
    // Watching again after every reveal asks again while the button is still in view.
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        onMore();
      }
    });
    watcher.observe(target);
    return () => {
      watcher.disconnect();
    };
  }, [rows, onMore]);
  return (
    <button ref={button} type="button" className={styles.more} onClick={onMore}>
      {strings.lives.showMore}
    </button>
  );
}

/**
 * Every life of a release as compact rows (W1's "All lives"), under the tabs of the kinds of life,
 * with a filter box. The lives come as plain data, so a row is only its own markup. The first
 * `LIVES_PER_PAGE` show, more are revealed as the reader scrolls or presses "Show more", and while
 * the box has text every match of the chosen kind shows.
 */
export function LifeList({
  release,
  tabs,
}: {
  readonly release: number;
  readonly tabs: readonly LifeListTab[];
}) {
  const text = strings.lives;
  const [query, setQuery] = useState('');
  const [revealed, setRevealed] = useState(LIVES_PER_PAGE);
  const reveal = useCallback(() => {
    setRevealed((count) => count + LIVES_PER_PAGE);
  }, []);
  return (
    <LifeTabs
      heading={text.listHeading}
      showAllLink={false}
      toolbar={
        <label className={styles.filter}>
          <span className="visually-hidden">{text.filterLabel}</span>
          <input
            type="search"
            className={styles.input}
            value={query}
            placeholder={text.filterPlaceholder}
            onChange={(event) => {
              setQuery(event.target.value);
              setRevealed(LIVES_PER_PAGE);
            }}
          />
        </label>
      }
      tabs={tabs.map((tab) => {
        const { shown, total } = visibleLives(tab.lives, query, revealed);
        const filtering = query.trim() !== '';
        return {
          id: tab.type,
          label: strings.home.start.tabs[tab.type],
          panel: (
            <div className={styles.rows}>
              {/* Always in the page, so screen readers announce the count as it changes. */}
              <p role="status" className={styles.status}>
                {!filtering
                  ? null
                  : shown.length === 0
                    ? fillTemplate(text.noMatch[tab.type], { query: query.trim() })
                    : plural(total, text.matches)}
              </p>
              {shown.map((life) => (
                <LifeCard key={life.id} {...life} href={hrefs.entity(release, life.id)} compact />
              ))}
              {shown.length < total ? <ShowMore rows={shown.length} onMore={reveal} /> : null}
            </div>
          ),
        };
      })}
    />
  );
}
