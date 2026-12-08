/**
 * How an open preview learns that the workspace changed (M70): every author save posts one
 * message here, and the preview, which is another tab or window of the same browser, draws
 * itself again. The message carries nothing; the preview asks the server what the workspace now
 * holds.
 */
export const WORKSPACE_CHANNEL = 'tw-workspace';

/** Tells every other open page of this browser that the workspace changed. */
export function announceWorkspaceChange(): void {
  if (typeof BroadcastChannel === 'undefined') {
    return;
  }
  const channel = new BroadcastChannel(WORKSPACE_CHANNEL);
  channel.postMessage('changed');
  channel.close();
}

/** Calls `listener` whenever another page announces a change; returns how to stop listening. */
export function onWorkspaceChange(listener: () => void): () => void {
  if (typeof BroadcastChannel === 'undefined') {
    return () => undefined;
  }
  const channel = new BroadcastChannel(WORKSPACE_CHANNEL);
  channel.onmessage = listener;
  return () => {
    channel.close();
  };
}
