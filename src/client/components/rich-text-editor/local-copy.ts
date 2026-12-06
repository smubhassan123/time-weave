import { parseRichTextField } from '@/shared/editor';
import type { RichTextField, RichTextValue } from '@/shared/editor';

/** Which record and field a working copy is for. `baseRevision` is the version it started from. */
export interface WorkingCopyTarget {
  readonly targetType: 'entity' | 'event' | 'participation' | 'reading_path_item' | 'passage';
  readonly targetId: string;
  readonly field: 'body' | 'narrative' | 'about' | 'note';
  readonly baseRevision: number | null;
}

/** What the browser keeps beside the server's copy, so a lost connection loses nothing. */
export interface LocalCopy<F extends RichTextField> {
  readonly value: RichTextValue<F>;
  /** True once the server has the same text; false means the browser's copy is the newer one. */
  readonly synced: boolean;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The browser's storage, or `null` where it is blocked (a private window can throw on access). */
export function browserStore(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const keyOf = (target: WorkingCopyTarget): string =>
  `time-weave:working-copy:${target.targetType}:${target.targetId}:${target.field}`;

/**
 * The browser's copy of a field, or `null` when there is none, it started from another revision
 * than the record is at, or it no longer reads as the field's schema. Storage can be missing or
 * throw (a private window), and then there is none.
 */
export function readLocalCopy<F extends RichTextField>(
  store: Store | null,
  target: WorkingCopyTarget,
  field: F,
): LocalCopy<F> | null {
  try {
    const raw = store?.getItem(keyOf(target));
    if (raw === null || raw === undefined) {
      return null;
    }
    const saved = JSON.parse(raw) as { synced?: unknown; value?: unknown; baseRevision?: unknown };
    if (saved.baseRevision !== target.baseRevision) {
      return null;
    }
    const parsed = parseRichTextField(field, saved.value);
    return parsed.ok ? { value: parsed.value, synced: saved.synced === true } : null;
  } catch {
    return null;
  }
}

export function writeLocalCopy<F extends RichTextField>(
  store: Store | null,
  target: WorkingCopyTarget,
  copy: LocalCopy<F>,
): void {
  try {
    store?.setItem(keyOf(target), JSON.stringify({ ...copy, baseRevision: target.baseRevision }));
  } catch {
    // The server's copy is the one that counts; the browser's is only a fallback.
  }
}

export function clearLocalCopy(store: Store | null, target: WorkingCopyTarget): void {
  try {
    store?.removeItem(keyOf(target));
  } catch {
    // Nothing was kept, or storage is not available.
  }
}
