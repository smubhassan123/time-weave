'use client';

import { useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

import { rovingIndex } from '@/client/helpers/roving-index';
import { applyDisplaySettings } from '@/client/reader/apply-display-settings';
import { readReaderCookie, saveDisplaySettings } from '@/client/reader/reader-cookie';
import { containsArabicScript } from '@/shared/conventions';
import {
  defaultDisplaySettings,
  displayOverridesOf,
  displaySettingKeys,
  displaySettingValues,
  displaySettingsSchema,
  withOverrides,
  withoutParams,
  type DisplaySettingKey,
  type DisplaySettings,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArabicText } from './arabic-text';
import styles from './display-settings-button.module.css';
import { ShareSection } from './share-section';

/** Compile-time check that the strings label every value the cookie schema allows. */
const optionLabels: { [K in DisplaySettingKey]: Record<DisplaySettings[K], string> } = {
  dates: strings.settings.dates.options,
  ages: strings.settings.ages.options,
  honorific: strings.settings.honorific.options,
  names: strings.settings.names.options,
  theme: strings.settings.theme.options,
};

const GROUPS = displaySettingKeys.map((key) => ({
  key,
  label: strings.settings[key].label,
  note: strings.settings[key].note,
  options: displaySettingValues[key].map((value) => ({
    value,
    label: (optionLabels[key] as Record<string, string>)[value] ?? value,
  })),
}));

function OptionLabel({ label }: { label: string }) {
  return containsArabicScript(label) ? <ArabicText>{label}</ArabicText> : label;
}

export interface DisplaySettingsButtonProps {
  readonly children: ReactNode;
  /**
   * What whoever opens the shared link sees, one line each, read when the panel opens (the
   * address is then the view as it is). Without it the panel shares the address alone.
   */
  readonly summary?: () => readonly string[];
  /** False for a page nobody else can open (the author's preview): there is nothing to share. */
  readonly shareable?: boolean;
}

/**
 * A button that opens the display settings panel (W12 on the web, M14 on narrow screens), with
 * "Share this view" under the settings. Choosing an option saves it to the reader cookie and
 * applies it to the page at once. A page opened from a link that carries `dates` or `ages` shows
 * those for this view only: the panel shows them as chosen, and they are not saved unless the
 * reader chooses them.
 */
export function DisplaySettingsButton({
  children,
  summary,
  shareable = true,
}: DisplaySettingsButtonProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [settings, setSettings] = useState<DisplaySettings>(defaultDisplaySettings);
  const [address, setAddress] = useState('');
  const [origin, setOrigin] = useState('');
  const [lines, setLines] = useState<readonly string[]>([]);

  function open() {
    setSettings(
      withOverrides(
        readReaderCookie(document.cookie).settings,
        displayOverridesOf(window.location.search),
      ),
    );
    setAddress(`${window.location.pathname}${window.location.search}`);
    setOrigin(window.location.origin);
    setLines(summary?.() ?? []);
    dialogRef.current?.showModal();
  }

  function close() {
    dialogRef.current?.close();
  }

  function choose(key: DisplaySettingKey, value: string) {
    const next = displaySettingsSchema.parse({ ...settings, [key]: value });
    setSettings(next);
    // What is saved is the reader's own settings with this choice, never a link's.
    saveDisplaySettings(
      displaySettingsSchema.parse({ ...readReaderCookie(document.cookie).settings, [key]: value }),
      document.cookie,
      (cookie) => {
        document.cookie = cookie;
      },
      window.location.protocol === 'https:',
    );
    applyDisplaySettings(document.documentElement, next);
    // The address says what the link chose; the reader has now chosen otherwise.
    const own = withoutParams(address, [key]);
    if (own !== address) {
      window.history.replaceState(window.history.state, '', own);
      setAddress(own);
    }
  }

  function onKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    key: DisplaySettingKey,
    index: number,
    values: string[],
  ) {
    const next = rovingIndex(event.key, index, values.length);
    const value = next === null ? undefined : values[next];
    if (next === null || value === undefined) {
      return;
    }
    event.preventDefault();
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLElement>('[role="radio"]')
      [next]?.focus();
    choose(key, value);
  }

  return (
    <>
      <button type="button" onClick={open}>
        {children}
      </button>
      <dialog ref={dialogRef} className={styles.panel} aria-labelledby={titleId}>
        <div className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {strings.settings.title}
          </h2>
          <div className={styles.actions}>
            <button type="button" className={styles.close} onClick={close}>
              {strings.settings.close}
            </button>
            <button type="button" className={styles.done} onClick={close}>
              {strings.settings.done}
            </button>
          </div>
        </div>
        {GROUPS.map((group) => (
          <div key={group.key} className={styles.group}>
            <span className={styles.groupLabel}>{group.label}</span>
            <div role="radiogroup" aria-label={group.label} className={styles.options}>
              {group.options.map((option, index) => {
                const checked = settings[group.key] === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    tabIndex={checked ? 0 : -1}
                    className={styles.option}
                    onClick={() => {
                      choose(group.key, option.value);
                    }}
                    onKeyDown={(event) => {
                      onKeyDown(
                        event,
                        group.key,
                        index,
                        group.options.map((item) => item.value),
                      );
                    }}
                  >
                    <OptionLabel label={option.label} />
                  </button>
                );
              })}
            </div>
            <span className={styles.note}>{group.note}</span>
          </div>
        ))}
        {shareable ? (
          <ShareSection address={address} origin={origin} settings={settings} lines={lines} />
        ) : null}
      </dialog>
    </>
  );
}
