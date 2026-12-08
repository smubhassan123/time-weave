import { afterEach, describe, expect, it, vi } from 'vitest';

import { WORKSPACE_CHANNEL, announceWorkspaceChange, onWorkspaceChange } from './workspace-channel';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the workspace channel', () => {
  it('delivers a change announced elsewhere to whoever listens, until they stop', async () => {
    const heard = vi.fn();
    const stop = onWorkspaceChange(heard);
    announceWorkspaceChange();
    await vi.waitFor(() => {
      expect(heard).toHaveBeenCalledTimes(1);
    });
    stop();
    announceWorkspaceChange();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('is named for the workspace', () => {
    expect(WORKSPACE_CHANNEL).toBe('tw-workspace');
  });

  it('does nothing where the browser has no channels', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    expect(() => {
      announceWorkspaceChange();
      onWorkspaceChange(() => undefined)();
    }).not.toThrow();
  });
});
