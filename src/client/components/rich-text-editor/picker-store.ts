/**
 * The state of the open picker (people or events), shared between the typing triggers inside
 * the editor and the panel that shows it. A plain store: the editor's suggestion callbacks write
 * to it and the panel reads it with `useSyncExternalStore`.
 */
export interface PickerItem {
  readonly key: string;
  readonly label: string;
  readonly line: string;
  /** A thread color for a person; `null` for an event. */
  readonly color: string | null;
  readonly choose: () => void;
}

export interface PickerView {
  readonly kind: 'person' | 'event';
  /** What the author typed after the trigger, shown in the "keep as plain text" row. */
  readonly typed: string;
  readonly items: readonly PickerItem[];
  readonly selected: number;
  /** Where the caret is, so the panel can open beside it. */
  readonly anchor: { readonly top: number; readonly left: number; readonly bottom: number } | null;
  /** Adds the typed name as a new person; `null` where that does not apply. */
  readonly addPerson: (() => void) | null;
  /** Leaves what was typed as plain text and closes the picker (what Esc does). */
  readonly dismiss: () => void;
}

export interface PickerStore {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => PickerView | null;
  open: (view: PickerView) => void;
  close: () => void;
  /** Moves the highlight; it wraps around. */
  move: (delta: number) => void;
  /** Chooses the highlighted item. False when nothing is offered, so Enter keeps its meaning. */
  chooseSelected: () => boolean;
}

export function createPickerStore(): PickerStore {
  let view: PickerView | null = null;
  const listeners = new Set<() => void>();
  const set = (next: PickerView | null) => {
    view = next;
    listeners.forEach((listener) => {
      listener();
    });
  };
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => view,
    open: set,
    close: () => {
      if (view !== null) {
        set(null);
      }
    },
    move: (delta) => {
      if (view === null || view.items.length === 0) {
        return;
      }
      const count = view.items.length;
      set({ ...view, selected: (view.selected + delta + count) % count });
    },
    chooseSelected: () => {
      const item = view?.items[view.selected];
      if (item === undefined) {
        return false;
      }
      item.choose();
      return true;
    },
  };
}
