'use client';

import { useRef, useState } from 'react';

import { EventPane, EventTray } from './event-pane';
import type { OpenEventProps } from './event-pane';
import { PaneBar } from './pane-bar';

/** The same width as the toolbar's View menu: under it weave v2 is a phone's. */
export const PHONE_QUERY = '(max-width: 719px)';

/**
 * The open event of weave v2 (M88): a resizable pane beside the canvas or the list on the web,
 * drawn after it as its sibling, or the shared tray on a phone, with the same content. `detail`
 * is `null` while no event is open.
 */
export function EventDetail({
  detail,
  phone,
  onStep,
  onClose,
}: {
  readonly detail: Omit<OpenEventProps, 'onStep' | 'onClose'> | null;
  readonly phone: boolean;
  readonly onStep: OpenEventProps['onStep'];
  readonly onClose: OpenEventProps['onClose'];
}) {
  // How wide the reader has dragged the pane while the page is open; `null` is its starting width.
  const [paneWidth, setPaneWidth] = useState<number | null>(null);
  const pane = useRef<HTMLElement>(null);
  if (detail === null) {
    return null;
  }
  return phone ? (
    <EventTray {...detail} onStep={onStep} onClose={onClose} />
  ) : (
    <>
      <PaneBar paneRef={pane} width={paneWidth} onWidth={setPaneWidth} />
      <EventPane {...detail} onStep={onStep} onClose={onClose} paneRef={pane} width={paneWidth} />
    </>
  );
}
