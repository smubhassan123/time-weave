'use client';

import { useSyncExternalStore } from 'react';
import type { CSSProperties, MouseEvent } from 'react';

import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import { keepPlainText } from './people';
import type { PickerItem, PickerStore } from './picker-store';
import styles from './rich-text-editor.module.css';

const text = strings.richTextEditor.picker;

/** Keeps the caret where it is: pressing a button in a picker must not take focus from the text. */
const keepFocus = (event: MouseEvent) => {
  event.preventDefault();
};

/** The matches of a picker, best first, with the highlighted one marked. */
export function PickerList({
  items,
  selected,
  label,
  empty,
}: {
  readonly items: readonly PickerItem[];
  readonly selected: number;
  readonly label: string;
  readonly empty: string;
}) {
  if (items.length === 0) {
    return <p className={styles.pickerEmpty}>{empty}</p>;
  }
  return (
    <div role="listbox" aria-label={label} className={styles.pickerList}>
      {items.map((item, index) => (
        <button
          key={item.key}
          type="button"
          role="option"
          aria-selected={index === selected}
          className={styles.option}
          onMouseDown={keepFocus}
          onClick={item.choose}
        >
          {item.color !== null && (
            <span
              aria-hidden="true"
              className={styles.optionMark}
              style={{ '--mark': item.color } as CSSProperties}
            />
          )}
          <span className={styles.optionText}>
            <span className={styles.optionName}>{item.label}</span>
            <span className={styles.optionLine}>{item.line}</span>
          </span>
          {index === selected && <span className={styles.optionKey}>{text.enter}</span>}
        </button>
      ))}
    </div>
  );
}

const WIDTH = 340;
const GAP = 6;

/** Where a floating picker opens: under the caret, kept inside the window. */
function placementOf(anchor: { top: number; left: number; bottom: number }): CSSProperties {
  const left = Math.max(8, Math.min(anchor.left, window.innerWidth - WIDTH - 8));
  const below = anchor.bottom + GAP;
  // Near the bottom of the window the list opens above the caret instead.
  return below + 280 > window.innerHeight && anchor.top > 300
    ? { left, bottom: window.innerHeight - anchor.top + GAP }
    : { left, top: below };
}

/**
 * The picker that opens while the author types `@`, `[[` or `#` (plan 7.9). It reads the open
 * picker from `store`; the typing triggers write to it. On a phone it docks above the toolbar.
 */
export function PickerPanel({ store }: { readonly store: PickerStore }) {
  const view = useSyncExternalStore(store.subscribe, store.getSnapshot, () => null);
  if (view === null) {
    return null;
  }
  const person = view.kind === 'person';
  const name = view.typed.replace(/^(@|\[\[|#)/u, '').trim();
  return (
    <div
      className={styles.pickerFloating}
      style={view.anchor === null ? { left: 8, top: 8 } : placementOf(view.anchor)}
    >
      <PickerList
        items={view.items}
        selected={view.selected}
        label={person ? text.people : text.events}
        empty={person ? text.nobody : text.noEvents}
      />
      <div className={styles.pickerFooter}>
        <span>{text.choose}</span>
        <button
          type="button"
          className={styles.pickerAction}
          onMouseDown={keepFocus}
          onClick={view.dismiss}
        >
          {keepPlainText(view.typed)}
        </button>
        {view.addPerson !== null && (
          <button
            type="button"
            className={styles.pickerAction}
            onMouseDown={keepFocus}
            onClick={view.addPerson}
          >
            {fillTemplate(text.newPersonNamed, { name })}
          </button>
        )}
      </div>
    </div>
  );
}
