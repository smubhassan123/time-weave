'use client';

import { useState } from 'react';

import { fillTemplate } from '@/shared/helpers';
import { MAX_SELECTED_ENTITIES, hrefs } from '@/shared/model';
import type { WeavesV2State } from '@/shared/model';
import { strings } from '@/shared/strings';

import { LifeCard } from './life-card';
import { visibleLives } from './life-filter';
import type { LifeListItem } from './life-list';
import { STARTER_LIVES } from './life-picker';
import { LifeSearchBox } from './life-search-box';
import { Sheet } from './sheet';
import styles from './weave-v2-add-life.module.css';

const text = strings.weavesV2.canvas;

/**
 * "+ Add a life" of weave v2's toolbar (M85): opens a sheet to search the release's lives, and a
 * life chosen is a link to the same address with that life added, so the page reads the weave
 * again once for each pick. `state` is the address now, its lives being the weave's.
 */
export function WeaveV2AddLife({
  release,
  state,
  lives,
}: {
  readonly release: number | null;
  readonly state: WeavesV2State;
  /** Every life of the release. */
  readonly lives: readonly LifeListItem[];
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const inWeave = state.entities ?? [];
  const offered = lives.filter((life) => !inWeave.includes(life.id));
  const { shown } = visibleLives(offered, query, STARTER_LIVES);
  const close = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <>
      <button
        type="button"
        disabled={inWeave.length >= MAX_SELECTED_ENTITIES}
        aria-label={strings.weave.controls.addLifeLabel}
        onClick={() => {
          setOpen(true);
        }}
      >
        {strings.weave.controls.addLife}
      </button>
      <Sheet open={open} onClose={close} title={text.addLife} fixedHeight>
        <div className={styles.add}>
          <LifeSearchBox
            wide
            label={text.addLifeSearch}
            placeholder={strings.picker.searchPlaceholder}
            value={query}
            onChange={setQuery}
          />
          {shown.length === 0 ? (
            <p role="status" className={styles.none}>
              {fillTemplate(text.nobody, { query: query.trim() })}
            </p>
          ) : (
            <ul className={styles.rows}>
              {shown.map((life) => (
                <li key={life.id}>
                  <LifeCard
                    {...life}
                    compact
                    href={hrefs.weavesV2(release, { ...state, entities: [...inWeave, life.id] })}
                    onOpen={close}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </Sheet>
    </>
  );
}
