import type { ReactNode } from 'react';

import type { WeaveBand, WeavesV2State } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { LifeListItem } from './life-list';
import { ReaderSwitchLink } from './reader-switch-link';
import { LifeChips } from './weave/life-chips';
import type { ChipLife } from './weave/life-chips';
import { ToggleSwitch } from './weave/toggle-switch';
import { ToolbarShare } from './weave/toolbar-share';
import { BandToggles, ViewMenu, ViewMenuSettings } from './weave/view-menu';
import { ViewSwitch } from './weave/view-switch';
import { WeaveV2AddLife } from './weave-v2-add-life';
import styles from './weave-v2-toolbar.module.css';
import { WeaveV2Years } from './weave-v2-years';
import { rangeText } from './weaves-v2-period';

export interface WeaveV2ToolbarProps {
  /** "4 lives": the page's heading, kept for the outline and screen readers. */
  readonly title: string;
  readonly release: number | null;
  /** The address now: its lives are the weave's, and what "+ Add a life" keeps. */
  readonly state: WeavesV2State;
  /** The lives of the weave, each with what picks its avatar. */
  readonly lives: readonly Required<ChipLife>[];
  /** Every life of the release, for "+ Add a life". */
  readonly allLives: readonly LifeListItem[];
  readonly current: 'weave' | 'list';
  readonly weaveHref: string;
  readonly listHref: string;
  /** The Share button. */
  readonly share: ReactNode;
  /** Shared moments only, and the bands that are on: the View menu's switches. */
  readonly sharedOnly: boolean;
  readonly bands: readonly WeaveBand[];
  readonly onSharedOnly: () => void;
  readonly onBand: (band: WeaveBand) => void;
  /** The same weave in the current weave (M86). */
  readonly backHref: string;
}

/** What the Years button says: the range the address shows ("570 CE – 610 CE"), else "Years". */
const yearsLabel = (state: WeavesV2State) =>
  rangeText(state.since ?? null, state.until ?? null) ?? strings.weavesV2.years.button;

/**
 * Weave v2's toolbar (M85, M86), under the site header: on the web one row, the lives as chips,
 * each with its avatar (M89), and "+ Add a life" on the left, then Years (M93), and on the right
 * "Back to the current weave", Weave | List, Share and the View menu (Shared moments only, the
 * Revelation and Hadith bands, Display settings). On a phone (M101) two rows: the chips alone
 * (M85), then Years and, as round icon buttons, Share and View, which opens a menu that also holds
 * Weave | List and the way back.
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
  sharedOnly,
  bands,
  onSharedOnly,
  onBand,
  backHref,
}: WeaveV2ToolbarProps) {
  const switcher = <ViewSwitch current={current} weaveHref={weaveHref} listHref={listHref} />;
  const back = <ReaderSwitchLink href={backHref} label={strings.weavesV2.back} />;
  return (
    <div className={styles.toolbar} role="group" aria-label={strings.weave.controls.label}>
      <h1 className="visually-hidden">{title}</h1>
      <LifeChips
        lives={lives}
        className={styles.lives}
        add={<WeaveV2AddLife release={release} state={state} lives={allLives} />}
      />
      <WeaveV2Years release={release} state={state} className={styles.years}>
        {yearsLabel(state)}
      </WeaveV2Years>
      <div className={styles.back}>{back}</div>
      <div className={styles.switch}>{switcher}</div>
      <ToolbarShare className={styles.share}>{share}</ToolbarShare>
      <div className={styles.menu}>
        <ViewMenu>
          <div className={styles.onPhone}>{switcher}</div>
          <ToggleSwitch pressed={sharedOnly} onToggle={onSharedOnly}>
            {strings.weave.controls.sharedOnly}
          </ToggleSwitch>
          <BandToggles bands={bands} onBand={onBand} />
          <div className={styles.onPhone}>{back}</div>
          <ViewMenuSettings />
        </ViewMenu>
      </div>
    </div>
  );
}

/**
 * The toolbar over the list of everyone's events (M94): "Everyone" in place of the lives, Years
 * (which keeps `everyone=1` in the address it opens), "Back to the weave" of the same window and
 * lives (in the View menu too, on a phone, where Years, Share and View are the second row as on
 * the weave), Share and the settings. There are no lives to add
 * and no Weave | List switch, as the list is all there is.
 */
export function WeaveV2EveryoneToolbar({
  release,
  state,
  share,
  backHref,
}: {
  readonly release: number | null;
  /** The address now, which Years keeps. */
  readonly state: WeavesV2State;
  readonly share: ReactNode;
  /** The weave of the same period or years and the same lives, or their busiest people. */
  readonly backHref: string;
}) {
  const text = strings.weavesV2.everyone;
  const back = <ReaderSwitchLink href={backHref} label={text.back} />;
  return (
    <div className={styles.toolbar} role="group" aria-label={strings.weave.controls.label}>
      <h1 className="visually-hidden">{text.title}</h1>
      <p className={styles.everyone}>{text.label}</p>
      <WeaveV2Years release={release} state={state} className={styles.years}>
        {yearsLabel(state)}
      </WeaveV2Years>
      <div className={styles.back}>{back}</div>
      <ToolbarShare className={styles.share}>{share}</ToolbarShare>
      <div className={styles.menu}>
        <ViewMenu>
          <div className={styles.onPhone}>{back}</div>
          <ViewMenuSettings />
        </ViewMenu>
      </div>
    </div>
  );
}
