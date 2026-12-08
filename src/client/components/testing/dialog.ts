/**
 * jsdom has `<dialog>` but not `showModal()` or `close()`. This gives them what a test needs of
 * them: `open` is set, and closing fires `close` as a browser does when Escape, a button or a
 * script closes the dialog.
 */
export function polyfillDialog(): void {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (this.hasAttribute('open')) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    }
  };
}
