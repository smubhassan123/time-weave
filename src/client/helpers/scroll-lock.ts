const COUNT = 'data-scroll-locks';
const RESTORE = 'data-scroll-restore';

/**
 * Stops the page behind from scrolling and returns the function that lets it again. Locks are
 * counted, on the page itself, so a sheet opened over a sheet keeps the page still until the last
 * one closes, and the page's own `overflow` is put back then, whatever it was.
 */
export function lockScroll(page: HTMLElement = document.documentElement): () => void {
  const count = Number(page.getAttribute(COUNT) ?? '0');
  if (count === 0) {
    page.setAttribute(RESTORE, page.style.overflow);
    page.style.overflow = 'hidden';
  }
  page.setAttribute(COUNT, String(count + 1));
  let released = false;
  return () => {
    if (released) {
      return;
    }
    released = true;
    const left = Number(page.getAttribute(COUNT) ?? '1') - 1;
    if (left > 0) {
      page.setAttribute(COUNT, String(left));
      return;
    }
    page.style.overflow = page.getAttribute(RESTORE) ?? '';
    page.removeAttribute(COUNT);
    page.removeAttribute(RESTORE);
  };
}
