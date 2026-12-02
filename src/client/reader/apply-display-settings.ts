import { displaySettingKeys, type DisplaySettings } from '@/shared/model';

/**
 * Settings are applied in the browser as `data-*` attributes on `<html>` (data-dates,
 * data-ages, data-honorific, data-names, data-theme); CSS shows the matching form. The
 * server HTML is the same for every reader, so one cached copy serves all.
 */
export function applyDisplaySettings(
  root: { setAttribute: (name: string, value: string) => void },
  settings: DisplaySettings,
): void {
  for (const key of displaySettingKeys) {
    root.setAttribute(`data-${key}`, settings[key]);
  }
}
