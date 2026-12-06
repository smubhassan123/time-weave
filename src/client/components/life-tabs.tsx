'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';

import { strings } from '@/shared/strings';

import styles from './life-tabs.module.css';
import { publicRoutes } from './public-routes';

export interface LifeTab {
  readonly id: string;
  readonly label: string;
  /** The server-rendered cards of this tab. */
  readonly panel: ReactNode;
}

/**
 * "Start with a life": the kinds of life as buttons, and the cards of the chosen kind. Every
 * panel is in the server HTML (the others are only hidden), so the page reads without scripts.
 * A tab with no lives is left out by the caller.
 */
export function LifeTabs({
  tabs,
  heading = strings.home.start.heading,
  showAllLink = true,
  toolbar = null,
}: {
  tabs: readonly LifeTab[];
  heading?: string;
  /** The link to the page of all lives, left out on that page. */
  showAllLink?: boolean;
  /** Under the heading and the kinds, above the cards: the filter box of the page of all lives. */
  toolbar?: ReactNode;
}) {
  const [chosen, choose] = useState(tabs[0]?.id);
  const panelId = useId();
  return (
    <section className={styles.tabs} aria-labelledby={`${panelId}-heading`}>
      <div className={styles.head}>
        <h2 id={`${panelId}-heading`} className={styles.heading}>
          {heading}
        </h2>
        <div className={styles.side}>
          {tabs.length > 1 ? (
            <div role="group" aria-label={strings.home.start.filter} className={styles.filter}>
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={styles.chip}
                  aria-pressed={tab.id === chosen}
                  aria-controls={`${panelId}-${tab.id}`}
                  onClick={() => {
                    choose(tab.id);
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          ) : null}
          {showAllLink ? (
            <Link href={publicRoutes.lives} className={styles.all}>
              {strings.home.start.allLives}
            </Link>
          ) : null}
        </div>
      </div>
      {toolbar}
      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={`${panelId}-${tab.id}`}
          className={styles.panel}
          hidden={tab.id !== chosen}
        >
          {tab.panel}
        </div>
      ))}
    </section>
  );
}
