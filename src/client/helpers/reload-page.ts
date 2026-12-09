/**
 * Loads the page again, so everything on it is read from the server anew. After a discard of
 * changes the editor starts over from what the workspace now holds, not from what it opened with.
 */
export function reloadPage(): void {
  window.location.reload();
}
