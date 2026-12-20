'use client';

import { useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

import { rovingIndex } from '@/client/helpers/roving-index';
import { applyDisplaySettings } from '@/client/reader/apply-display-settings';
import { currentSettings } from '@/client/reader/current-settings';
import { readReaderCookie, saveDisplaySettings } from '@/client/reader/reader-cookie';
import { containsArabicScript } from '@/shared/conventions';
import {
  defaultDisplaySettings,
  displaySettingKeys,
  displaySettingValues,
  displaySettingsSchema,
  withoutParams,
  type DisplaySettingKey,
  type DisplaySettings,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArabicText } from './arabic-text';
import styles from './display-settings-button.module.css';
import { ShareButton } from './share-button';
import { Sheet } from './sheet';

/** Compile-time check that the strings label every value the cookie schema allows. */
const optionLabels: { [K in DisplaySettingKey]: Record<DisplaySettings[K], string> } = {
  dates: strings.settings.dates.options,
  ages: strings.settings.ages.options,
  honorific: strings.settings.honorific.options,
  names: strings.settings.names.options,
  theme: strings.settings.theme.options,
};

/**
 * A group whose longest option is longer than this many characters is a list of full-width rows
 * on phones, not a segmented row (M102): "peace and blessings be upon him" does not fit a third
 * of a 320px screen in two lines. Decided by the words, not by measuring the page.
 */
const LIST_AFTER_CHARACTERS = 20;

const GROUPS = displaySettingKeys.map((key) => {
  const options = displaySettingValues[key].map((value) => ({
    value,
    label: (optionLabels[key] as Record<string, string>)[value] ?? value,
  }));
  return {
    key,
    label: strings.settings[key].label,
    note: strings.settings[key].note,
    list: options.some((option) => option.label.length > LIST_AFTER_CHARACTERS),
    options,
  };
});

function OptionLabel({ label }: { label: string }) {
  return containsArabicScript(label) ? <ArabicText>{label}</ArabicText> : label;
}

export interface DisplaySettingsButtonProps {
  readonly children: ReactNode;
  /**
   * What whoever opens the shared link sees, one line each, read when the share dialog opens
   * (the address is then the view as it is). Without it the dialog shares the address alone.
   */
  readonly summary?: () => readonly string[];
  /** False for a page nobody else can open (the author's preview): there is nothing to share. */
  readonly shareable?: boolean;
  /** False for reader v2, whose shared link always follows the latest release (M80). */
  readonly pinnable?: boolean;
}

export interface DisplaySettingsSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

/**
 * The display settings dialog (W12 on the web, M14 on narrow screens). Choosing an option saves it
 * to the reader cookie and applies it to the page at once. A page opened from a link that carries
 * `dates` or `ages` shows those for this view only: the dialog shows them as chosen, and they are
 * not saved unless the reader chooses them.
 */
export function DisplaySettingsSheet({ open, onClose }: DisplaySettingsSheetProps) {
  const [settings, setSettings] = useState<DisplaySettings>(() =>
    open ? currentSettings() : defaultDisplaySettings,
  );

  // Each time it opens, it shows what the page has now (a link's `dates` or `ages` included).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setSettings(currentSettings());
    }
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
    const address = `${window.location.pathname}${window.location.search}`;
    const own = withoutParams(address, [key]);
    if (own !== address) {
      window.history.replaceState(window.history.state, '', own);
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
    <Sheet open={open} onClose={onClose} title={strings.settings.title}>
      {GROUPS.map((group) => (
        <div key={group.key} className={styles.group}>
          <span className={styles.groupLabel}>{group.label}</span>
          <div
            role="radiogroup"
            aria-label={group.label}
            className={styles.options}
            data-layout={group.list ? 'list' : 'row'}
          >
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
    </Sheet>
  );
}

/**
 * A button that opens the display settings dialog, and beside it a Share button that opens its
 * own dialog.
 */
export function DisplaySettingsButton({
  children,
  summary,
  shareable = true,
  pinnable = true,
}: DisplaySettingsButtonProps) {
  const [opened, setOpened] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpened(true);
        }}
      >
        {children}
      </button>
      <DisplaySettingsSheet
        open={opened}
        onClose={() => {
          setOpened(false);
        }}
      />
      {shareable ? <ShareButton summary={summary} pinnable={pinnable} /> : null}
    </>
  );
}
