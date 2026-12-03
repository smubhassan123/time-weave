import { describe, expect, it } from 'vitest';

import type { RichTextValue } from '@/shared/editor';

import { clearLocalCopy, readLocalCopy, writeLocalCopy } from './local-copy';
import type { WorkingCopyTarget } from './local-copy';

const target: WorkingCopyTarget = {
  targetType: 'event',
  targetId: '00000000-0000-4000-8000-0000000000d1',
  field: 'body',
  baseRevision: 3,
};
const value: RichTextValue<'story'> = {
  schemaVersion: 1,
  doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Badr' }] }] },
};

function memoryStore() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, text: string) => void data.set(key, text),
    removeItem: (key: string) => void data.delete(key),
  };
}

describe('the browser’s copy of a field', () => {
  it('is read back as written, with whether the server has the same text', () => {
    const store = memoryStore();
    writeLocalCopy(store, target, { value, synced: false });
    expect(readLocalCopy(store, target, 'story')).toEqual({ value, synced: false });
    writeLocalCopy(store, target, { value, synced: true });
    expect(readLocalCopy(store, target, 'story')?.synced).toBe(true);
  });

  it('is not offered once the record has moved on to another revision', () => {
    const store = memoryStore();
    writeLocalCopy(store, target, { value, synced: false });
    expect(readLocalCopy(store, { ...target, baseRevision: 4 }, 'story')).toBeNull();
  });

  it('is gone when cleared, and absent for another field of the record', () => {
    const store = memoryStore();
    writeLocalCopy(store, target, { value, synced: false });
    expect(readLocalCopy(store, { ...target, field: 'narrative' }, 'account')).toBeNull();
    clearLocalCopy(store, target);
    expect(readLocalCopy(store, target, 'story')).toBeNull();
  });

  it('is never trusted: text that is not a document of the field is ignored', () => {
    const store = memoryStore();
    store.setItem(
      'time-weave:working-copy:event:00000000-0000-4000-8000-0000000000d1:body',
      JSON.stringify({ value: { schemaVersion: 1, doc: { type: 'nonsense' } }, baseRevision: 3 }),
    );
    expect(readLocalCopy(store, target, 'story')).toBeNull();
    store.setItem(
      'time-weave:working-copy:event:00000000-0000-4000-8000-0000000000d1:body',
      '{not json',
    );
    expect(readLocalCopy(store, target, 'story')).toBeNull();
  });

  it('is simply absent where the browser has no storage, or refuses it', () => {
    const refusing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => {
      writeLocalCopy(refusing, target, { value, synced: false });
      clearLocalCopy(refusing, target);
    }).not.toThrow();
    expect(readLocalCopy(refusing, target, 'story')).toBeNull();
    expect(readLocalCopy(null, target, 'story')).toBeNull();
  });
});
