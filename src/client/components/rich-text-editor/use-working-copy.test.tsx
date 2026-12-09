// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { RichTextValue } from '@/shared/editor';

import { readLocalCopy } from './local-copy';
import type { WorkingCopyTarget } from './local-copy';
import { AUTOSAVE_PAUSE_MS, useWorkingCopy } from './use-working-copy';

const { saveWorkingCopy, saveEdit, dropWorkingCopy } = vi.hoisted(() => ({
  saveWorkingCopy: vi.fn((_request: unknown) =>
    Promise.resolve({ ok: true as const, data: { updatedAt: '2026-12-03T00:00:00Z' } }),
  ),
  saveEdit: vi.fn(),
  dropWorkingCopy: vi.fn((_key: unknown) =>
    Promise.resolve({ ok: true as const, data: { dropped: true } }),
  ),
}));
vi.mock('@/client/api/author-api', () => ({
  authorApi: { saveWorkingCopy, saveEdit, dropWorkingCopy },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const target: WorkingCopyTarget = {
  targetType: 'event',
  targetId: '00000000-0000-4000-8000-0000000000d1',
  field: 'body',
  baseRevision: 2,
};

const textOf = (text: string): RichTextValue<'story'> => ({
  schemaVersion: 1,
  doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
});

let root: Root;
let keep: ReturnType<typeof useWorkingCopy>;

function mount(workingCopy: WorkingCopyTarget | null) {
  function Probe() {
    keep = useWorkingCopy(workingCopy);
    return null;
  }
  act(() => {
    root.render(<Probe />);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  saveWorkingCopy.mockClear();
  saveEdit.mockClear();
  dropWorkingCopy.mockClear();
  root = createRoot(document.createElement('div'));
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
  vi.useRealTimers();
});

describe('keeping a working copy while the author writes', () => {
  it('makes one working copy after a pause, never a version, however much was typed', async () => {
    mount(target);
    for (let count = 1; count <= 16; count++) {
      act(() => {
        keep.change(textOf(`word ${String(count)}`));
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
    }
    expect(saveWorkingCopy).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_PAUSE_MS);
    });
    expect(saveWorkingCopy).toHaveBeenCalledTimes(1);
    expect(saveWorkingCopy).toHaveBeenCalledWith({
      ...target,
      value: textOf('word 16'),
    });
    expect(saveEdit).not.toHaveBeenCalled();
    expect(keep.state).toBe('kept');
  });

  it('also keeps the text in the browser, marked as the server’s once it has it', async () => {
    mount(target);
    act(() => {
      keep.change(textOf('kept'));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_PAUSE_MS);
    });
    expect(readLocalCopy(window.localStorage, target, 'story')).toEqual({
      value: textOf('kept'),
      synced: true,
    });
  });

  it('keeps the browser’s copy as unsynced when the server cannot be reached', async () => {
    saveWorkingCopy.mockResolvedValueOnce({
      ok: false as never,
      data: undefined as never,
      error: { code: 'network', message: 'Offline', details: [] },
    } as never);
    mount(target);
    act(() => {
      keep.change(textOf('offline'));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_PAUSE_MS);
    });
    expect(keep.state).toBe('failed');
    expect(readLocalCopy(window.localStorage, target, 'story')?.synced).toBe(false);
  });

  it('writes what is unwritten when the editor is left', async () => {
    mount(target);
    act(() => {
      keep.change(textOf('last words'));
    });
    await act(async () => {
      root.unmount();
      await Promise.resolve();
    });
    expect(saveWorkingCopy).toHaveBeenCalledTimes(1);
    expect(saveEdit).not.toHaveBeenCalled();
    root = createRoot(document.createElement('div'));
  });

  it('forgets a text the author threw away: nothing is written, and the server drops its copy', async () => {
    mount(target);
    act(() => {
      keep.change(textOf('typed, then thrown away'));
    });
    act(() => {
      keep.drop();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_PAUSE_MS * 2);
    });
    expect(saveWorkingCopy).not.toHaveBeenCalled();
    expect(readLocalCopy(window.localStorage, target, 'story')).toBeNull();
    expect(dropWorkingCopy).toHaveBeenCalledWith({
      targetType: target.targetType,
      targetId: target.targetId,
      field: target.field,
    });
  });

  it('writes nothing for a record that does not exist yet', async () => {
    mount(null);
    act(() => {
      keep.change(textOf('draft of a new event'));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_PAUSE_MS * 5);
    });
    expect(saveWorkingCopy).not.toHaveBeenCalled();
  });

  it('forgets the copy when a version was written with its text', async () => {
    mount(target);
    act(() => {
      keep.change(textOf('about to be saved'));
    });
    act(() => {
      keep.discard();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_PAUSE_MS * 2);
    });
    expect(saveWorkingCopy).not.toHaveBeenCalled();
    expect(readLocalCopy(window.localStorage, target, 'story')).toBeNull();
    expect(keep.state).toBe('idle');
  });
});
