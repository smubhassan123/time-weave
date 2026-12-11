'use client';

import { useEffect, useId, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';

import { lockScroll } from '@/client/helpers/scroll-lock';
import { strings } from '@/shared/strings';

import { bindSheetSwipe } from './sheet-swipe';
import styles from './sheet.module.css';

export interface SheetProps {
  readonly open: boolean;
  /** Called once the sheet has closed, however it closed: its buttons, Escape, a tap on the dimmed page, a swipe. */
  readonly onClose: () => void;
  /** Names the sheet, and is its heading unless `header` replaces it. */
  readonly title: string;
  readonly id?: string | undefined;
  /** A little wider than the default card, for the share link. */
  readonly wide?: boolean;
  /** As high as a phone allows however little is in it, so a sheet whose content changes does not jump. */
  readonly tall?: boolean;
  /**
   * One height set by the screen, not by the content, for a sheet with a search box over results,
   * so that typing never makes it jump. Its body no longer scrolls: the content fills it and scrolls
   * what it needs to, such as the results below the search box.
   */
  readonly fixedHeight?: boolean;
  /** In place of the title and its Close and Done buttons: the weave's plate, which has its own close button. */
  readonly header?: ReactNode;
  /** The header is on the paper, so the handle sits above it in its own room rather than lying over a dark plate. */
  readonly headerOnPaper?: boolean;
  /** Stays at the bottom while the body scrolls. */
  readonly footer?: ReactNode;
  /** The body that scrolls, for a sheet that has to scroll it back to the top. */
  readonly bodyRef?: RefObject<HTMLDivElement | null>;
  readonly children: ReactNode;
}

/**
 * The one overlay of the public pages (M69, W12, M14): a modal `<dialog>` that dims the page and
 * stops it scrolling. On a phone it is a bottom sheet that slides up, has a handle, and closes
 * with a swipe down, a tap on the dimmed page, Escape or its Done button; from 720px it is a
 * centred card with Close and Done. Its body scrolls inside it and its footer stays in view; with
 * `fixedHeight` (M91) it keeps one height whatever is in it, and its content scrolls instead.
 */
export function Sheet({
  open,
  onClose,
  title,
  id,
  wide = false,
  tall = false,
  fixedHeight = false,
  header,
  headerOnPaper = false,
  footer,
  bodyRef,
  children,
}: SheetProps) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const ownBody = useRef<HTMLDivElement>(null);
  const body = bodyRef ?? ownBody;
  // A press that began inside the sheet and ended on the dimmed page, as a text selection can, is not a tap on it.
  const pressedOutside = useRef(false);

  useEffect(() => {
    const element = dialog.current;
    if (element === null) {
      return;
    }
    if (open && !element.open) {
      element.showModal();
    } else if (!open && element.open) {
      element.close();
    }
  }, [open]);

  useEffect(() => {
    const element = dialog.current;
    if (!open || element === null) {
      return undefined;
    }
    const unlock = lockScroll();
    const unbind = bindSheetSwipe(element, body.current);
    return () => {
      unbind();
      unlock();
    };
  }, [open, body]);

  const close = () => {
    dialog.current?.close();
  };
  const custom = header !== undefined;
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- a tap on the dimmed page lands on the dialog itself; Escape and the buttons do the same by keyboard
    <dialog
      ref={dialog}
      id={id}
      className={[
        styles.sheet,
        wide ? styles.wide : '',
        tall ? styles.tall : '',
        fixedHeight ? styles.fixed : '',
      ].join(' ')}
      aria-labelledby={custom ? undefined : titleId}
      aria-label={custom ? title : undefined}
      onClose={(event) => {
        // React lets `close` bubble through its tree, so a sheet inside this one must not close it too.
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      onPointerDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && pressedOutside.current) {
          close();
        }
      }}
    >
      <div
        className={[styles.top, custom && !headerOnPaper ? styles.over : ''].join(' ')}
        data-sheet-grip=""
      >
        <span className={styles.handle} aria-hidden="true" />
        {custom ? (
          header
        ) : (
          <div className={styles.header}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            <div className={styles.actions}>
              <button type="button" className={styles.close} onClick={close}>
                {strings.sheet.close}
              </button>
              <button type="button" className={styles.done} onClick={close}>
                {strings.sheet.done}
              </button>
            </div>
          </div>
        )}
      </div>
      <div ref={body} className={[styles.body, footer === undefined ? styles.last : ''].join(' ')}>
        {children}
      </div>
      {footer === undefined ? null : <div className={styles.footer}>{footer}</div>}
    </dialog>
  );
}
