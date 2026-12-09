import Link from 'next/link';
import type { ReactNode } from 'react';

import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import { DisplaySettingsButton } from '../display-settings-button';
import { publicRoutes } from '../public-routes';
import { SiyarMark } from '../siyar-mark';

import { PIGMENTS } from './layout';
import { ViewMenu } from './view-menu';
import { ViewSwitch } from './view-switch';
import { Name } from './weave-names';
import type { WeaveLifeView } from './weave-names';
import styles from './weave-toolbar.module.css';

const text = strings.weave;

export type ToolbarLife = Pick<
  WeaveLifeView,
  'id' | 'name' | 'arabic' | 'honorific' | 'readHref' | 'removeHref'
>;

export interface WeaveToolbarProps {
  /** "4 lives": the page's heading, which a phone shows in the bar. */
  readonly title: string;
  readonly lives: readonly ToolbarLife[];
  readonly addHref: string;
  readonly current: 'weave' | 'list';
  readonly weaveHref: string;
  readonly listHref: string;
  /** "Jump to…", for the weave. */
  readonly jump?: ReactNode;
  /** The Share button. */
  readonly share: ReactNode;
  /** What the View menu lists above Display settings. */
  readonly viewOptions?: ReactNode;
}

/**
 * The one toolbar of the weave and of its list (W3, M5): the menu mark, the lives in view with
 * "+ Add a life", Jump, Weave | List, Share, and the View menu. A phone gets the same parts in two
 * rows: back, the title, Weave | List and Share on top, and the lives scrolling sideways under it.
 */
export function WeaveToolbar({
  title,
  lives,
  addHref,
  current,
  weaveHref,
  listHref,
  jump = null,
  share,
  viewOptions = null,
}: WeaveToolbarProps) {
  return (
    <div className={styles.toolbar} role="group" aria-label={text.controls.label}>
      <Link href={publicRoutes.home} className={styles.mark} aria-label={strings.appName}>
        <SiyarMark />
      </Link>
      <Link href={publicRoutes.weaves} className={styles.back} aria-label={text.toolbar.back}>
        <span aria-hidden="true">‹</span>
      </Link>
      <h1 className={styles.title}>{title}</h1>
      <ul className={styles.lives} aria-label={text.livesLabel}>
        {lives.map((life, index) => (
          <li key={life.id} className={styles.chip}>
            <span
              className={styles.dot}
              aria-hidden="true"
              style={{ background: `var(--thread-${String((index % PIGMENTS) + 1)})` }}
            />
            <Link href={life.readHref} className={styles.name}>
              <Name life={life} />
            </Link>
            {life.removeHref === null ? null : (
              <Link
                href={life.removeHref}
                className={styles.remove}
                aria-label={fillTemplate(text.lane.removeLabel, { name: life.name })}
              >
                {text.lane.removeMark}
              </Link>
            )}
          </li>
        ))}
        <li>
          <Link href={addHref} className={styles.add} aria-label={text.controls.addLifeLabel}>
            {text.controls.addLife}
          </Link>
        </li>
      </ul>
      {jump === null ? null : <div className={styles.jump}>{jump}</div>}
      <ViewSwitch current={current} weaveHref={weaveHref} listHref={listHref} />
      <div className={styles.share}>{share}</div>
      <ViewMenu>
        {viewOptions}
        <div className={styles.settings}>
          <DisplaySettingsButton shareable={false}>
            {strings.footer.displaySettings}
          </DisplaySettingsButton>
        </div>
      </ViewMenu>
    </div>
  );
}
