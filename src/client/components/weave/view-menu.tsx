'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { useMediaQuery } from '@/client/helpers/use-media-query';
import { WEAVE_BANDS } from '@/shared/model';
import type { ComparisonState, WeaveBand } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DisplaySettingsButton } from '../display-settings-button';
import { Sheet } from '../sheet';

import { ToggleSwitch } from './toggle-switch';
import styles from './view-menu.module.css';

const text = strings.weave;

/** Narrower than this the menu is a sheet from the bottom rather than a dropdown (M69). */
const PHONE_QUERY = '(max-width: 719px)';

/**
 * The "View" menu of the toolbar (W3): a button that opens a panel of choices over the weave, a
 * dropdown on the web and a `Sheet` on a phone (M69). Escape and a click anywhere else close it.
 * The panel is always in the page (hidden while closed), so the choices in it are there for a
 * reader who has not opened it, and a dialog opened from inside it (Display settings) stays where
 * it is while it is open.
 */
export function ViewMenu({ children }: { readonly children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const phone = useMediaQuery(PHONE_QUERY);

  useEffect(() => {
    if (!open || phone) {
      return undefined;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open, phone]);

  return (
    <div ref={root} className={styles.menu}>
      <button
        ref={button}
        type="button"
        className={styles.button}
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup={phone ? 'dialog' : 'true'}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" className={styles.icon}>
          <path d="M2 5 H16 M2 13 H16" />
          <circle cx="6" cy="5" r="2" />
          <circle cx="12" cy="13" r="2" />
        </svg>
        <span className={styles.label}>{text.toolbar.view}</span>
      </button>
      {phone ? (
        <Sheet
          id={panelId}
          open={open}
          onClose={() => {
            setOpen(false);
          }}
          title={text.toolbar.viewLabel}
        >
          {children}
        </Sheet>
      ) : (
        <div
          id={panelId}
          className={styles.panel}
          role="group"
          aria-label={text.toolbar.viewLabel}
          hidden={!open}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** Display settings, the last item of the View menu. */
export function ViewMenuSettings() {
  return (
    <div className={styles.settings}>
      <DisplaySettingsButton shareable={false}>
        {strings.footer.displaySettings}
      </DisplaySettingsButton>
    </div>
  );
}

/** The Revelation and Hadith bands as switches (the weave's View menu, and weave v2's). */
export function BandToggles({
  bands,
  onBand,
}: {
  readonly bands: readonly WeaveBand[];
  readonly onBand: (band: WeaveBand) => void;
}) {
  return (
    <div className={styles.bands} role="group" aria-label={text.controls.bands}>
      {WEAVE_BANDS.map((band) => (
        <ToggleSwitch
          key={band}
          pressed={bands.includes(band)}
          onToggle={() => {
            onBand(band);
          }}
        >
          {text.controls[band]}
        </ToggleSwitch>
      ))}
    </div>
  );
}

/**
 * What the weave lets the reader change about how it is drawn, as the View menu lists it: lanes
 * or one merged stream, the Revelation and Hadith bands, and the legend of the marks. Each calls the same function the
 * weave's state changes through, so the address says the same whichever way it was chosen.
 */
export function ViewOptions({
  mode,
  bands,
  legend,
  onMode,
  onBand,
}: {
  readonly mode: ComparisonState['mode'];
  readonly bands: readonly WeaveBand[];
  /** The legend of the marks on the canvas, a disclosure at the end of the menu. */
  readonly legend: ReactNode;
  readonly onMode: (mode: ComparisonState['mode']) => void;
  readonly onBand: (band: WeaveBand) => void;
}) {
  return (
    <>
      <div className={styles.segmented} role="group" aria-label={text.controls.layout}>
        {(['lanes', 'merged'] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={mode === option}
            onClick={() => {
              onMode(option);
            }}
          >
            {text.controls[option]}
          </button>
        ))}
      </div>
      <BandToggles bands={bands} onBand={onBand} />
      {legend}
    </>
  );
}
