import Link from 'next/link';
import type { ReactNode } from 'react';

import { hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import { publicRoutes } from '../public-routes';
import { ReaderSwitchLink } from '../reader-switch-link';
import { SiyarMark } from '../siyar-mark';

import { LifeChips } from './life-chips';
import type { ChipLife } from './life-chips';
import { ToolbarShare } from './toolbar-share';
import { ViewMenu, ViewMenuSettings } from './view-menu';
import { ViewSwitch } from './view-switch';
import styles from './weave-toolbar.module.css';

const text = strings.weave;

export type ToolbarLife = ChipLife;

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
  /** The same weave in weave v2 (M86); `null` where v2 cannot show it (the author's preview). */
  readonly v2Href: string | null;
}

/**
 * The one toolbar of the weave and of its list (W3, M5): the menu mark, the lives in view with
 * "+ Add a life", Jump, "Try the new weave", Weave | List, Share, and the View menu. A phone gets
 * the same parts in two rows: back, the title, Weave | List and Share on top, and the lives
 * scrolling sideways under it, and the link to weave v2 is in the View menu.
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
  v2Href,
}: WeaveToolbarProps) {
  const tryNew =
    v2Href === null ? null : <ReaderSwitchLink href={v2Href} label={strings.weavesV2.try} />;
  return (
    <div className={styles.toolbar} role="group" aria-label={text.controls.label}>
      <Link href={publicRoutes.home} className={styles.mark} aria-label={strings.appName}>
        <SiyarMark />
      </Link>
      <Link href={hrefs.weaves([])} className={styles.back} aria-label={text.toolbar.back}>
        <span aria-hidden="true">‹</span>
      </Link>
      <h1 className={styles.title}>{title}</h1>
      <LifeChips
        lives={lives}
        className={styles.lives}
        add={
          <Link href={addHref} aria-label={text.controls.addLifeLabel}>
            {text.controls.addLife}
          </Link>
        }
      />
      {jump === null ? null : <div className={styles.jump}>{jump}</div>}
      {tryNew === null ? null : <div className={styles.tryOnWeb}>{tryNew}</div>}
      <ViewSwitch current={current} weaveHref={weaveHref} listHref={listHref} />
      <ToolbarShare className={undefined}>{share}</ToolbarShare>
      <ViewMenu>
        {viewOptions}
        {tryNew === null ? null : <div className={styles.tryOnPhone}>{tryNew}</div>}
        <ViewMenuSettings />
      </ViewMenu>
    </div>
  );
}
