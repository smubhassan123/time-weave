import type { ReactNode } from 'react';

import type { WeavesV2State } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { LifeListItem } from './life-list';
import { LifeChips } from './weave/life-chips';
import type { ChipLife } from './weave/life-chips';
import { ToolbarShare } from './weave/toolbar-share';
import { ViewMenu, ViewMenuSettings } from './weave/view-menu';
import { ViewSwitch } from './weave/view-switch';
import { WeaveV2AddLife } from './weave-v2-add-life';
import styles from './weave-v2-toolbar.module.css';

export interface WeaveV2ToolbarProps {
  /** "4 lives": the page's heading, kept for the outline and screen readers. */
  readonly title: string;
  readonly release: number | null;
  /** The address now: its lives are the weave's, and what "+ Add a life" keeps. */
  readonly state: WeavesV2State;
  readonly lives: readonly ChipLife[];
  /** Every life of the release, for "+ Add a life". */
  readonly allLives: readonly LifeListItem[];
  readonly current: 'weave' | 'list';
  readonly weaveHref: string;
  readonly listHref: string;
  /** The Share button. */
  readonly share: ReactNode;
}

/**
 * Weave v2's toolbar (M85), under the site header: on the web the lives as chips with "+ Add a
 * life" on the left, and Weave | List and Share on the right; on a phone the chips, Share, and a
 * settings button that opens the View menu (Weave | List and Display settings).
 */
export function WeaveV2Toolbar({
  title,
  release,
  state,
  lives,
  allLives,
  current,
  weaveHref,
  listHref,
  share,
}: WeaveV2ToolbarProps) {
  const switcher = <ViewSwitch current={current} weaveHref={weaveHref} listHref={listHref} />;
  return (
    <div className={styles.toolbar} role="group" aria-label={strings.weave.controls.label}>
      <h1 className="visually-hidden">{title}</h1>
      <LifeChips
        lives={lives}
        className={styles.lives}
        add={<WeaveV2AddLife release={release} state={state} lives={allLives} />}
      />
      <div className={styles.switch}>{switcher}</div>
      <ToolbarShare>{share}</ToolbarShare>
      <div className={styles.menu}>
        <ViewMenu>
          {switcher}
          <ViewMenuSettings />
        </ViewMenu>
      </div>
    </div>
  );
}
