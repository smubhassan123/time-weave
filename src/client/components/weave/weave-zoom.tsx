import { ZOOM_MAX } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ToggleSwitch } from './toggle-switch';
import styles from './weave-zoom.module.css';

const text = strings.weave.controls;

/** How many zoom levels the − and + buttons move: about 1.6 times closer, as in W3. */
const ZOOM_STEP = 10;

/**
 * What floats over the canvas (W3, M5): − [slider] + with "About N years in view" and "Shared
 * moments only" at the bottom left on the web, and on a phone the + and − buttons on the right
 * edge and the filter at the bottom left.
 */
export function WeaveZoom({
  zoom,
  zoomName,
  sharedOnly,
  onZoom,
  onSharedOnly,
}: {
  readonly zoom: number;
  /** "About 3 years in view". */
  readonly zoomName: string;
  readonly sharedOnly: boolean;
  /** The level asked for, which the weave clamps to the zoom's range. */
  readonly onZoom: (level: number) => void;
  readonly onSharedOnly: () => void;
}) {
  return (
    <div className={styles.floating}>
      <div className={styles.zoom} role="group" aria-label={text.zoom.label}>
        <button
          type="button"
          aria-label={text.zoom.out}
          disabled={zoom === 0}
          onClick={() => {
            onZoom(zoom - ZOOM_STEP);
          }}
        >
          −
        </button>
        <input
          type="range"
          min={0}
          max={ZOOM_MAX}
          step={1}
          value={zoom}
          aria-label={text.zoom.level}
          aria-valuetext={zoomName}
          onChange={(event) => {
            onZoom(Number(event.currentTarget.value));
          }}
        />
        <button
          type="button"
          aria-label={text.zoom.in}
          disabled={zoom === ZOOM_MAX}
          onClick={() => {
            onZoom(zoom + ZOOM_STEP);
          }}
        >
          +
        </button>
        <span className={styles.zoomName} aria-live="polite">
          {zoomName}
        </span>
      </div>
      <ToggleSwitch pressed={sharedOnly} onToggle={onSharedOnly}>
        {text.sharedOnly}
      </ToggleSwitch>
    </div>
  );
}
