// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { WorkspaceEdit } from '@/shared/model';

import { useSaveOnLeave } from './use-save-on-leave';

const { saveEdit } = vi.hoisted(() => ({ saveEdit: vi.fn() }));
vi.mock('@/client/api/author-api', () => ({ authorApi: { saveEdit } }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const edit = { summary: 'Edited', operations: [] } as unknown as WorkspaceEdit;

function mount(): () => void {
  let skip: () => void = () => undefined;
  function Probe() {
    skip = useSaveOnLeave(() => edit);
    return null;
  }
  const root = createRoot(document.createElement('div'));
  act(() => {
    root.render(<Probe />);
  });
  return skip;
}

describe('useSaveOnLeave', () => {
  afterEach(() => {
    saveEdit.mockClear();
  });

  it('writes what is unsaved when the page is hidden', () => {
    mount();
    window.dispatchEvent(new Event('pagehide'));
    expect(saveEdit).toHaveBeenCalledWith(edit, { keepalive: true });
  });

  it('writes nothing once skipped, as after a discard of changes (M83)', () => {
    const skip = mount();
    skip();
    window.dispatchEvent(new Event('pagehide'));
    expect(saveEdit).not.toHaveBeenCalled();
  });
});
