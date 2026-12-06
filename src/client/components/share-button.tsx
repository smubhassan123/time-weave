'use client';

import { useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { currentSettings } from '@/client/reader/current-settings';
import { defaultDisplaySettings } from '@/shared/model';
import type { DisplaySettings } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DialogShell } from './dialog-shell';
import { ShareSection } from './share-section';

export interface ShareButtonProps {
  /**
   * What whoever opens the shared link sees, one line each, read when the dialog opens (the
   * address is then the view as it is). Without it the dialog shares the address alone.
   */
  readonly summary?: (() => readonly string[]) | undefined;
  readonly children?: ReactNode;
}

/** A button that opens the share dialog (W12, M14): the link to this page as it is now. */
export function ShareButton({ summary, children = strings.share.button }: ShareButtonProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<{
    address: string;
    origin: string;
    settings: DisplaySettings;
    lines: readonly string[];
  }>({ address: '', origin: '', settings: defaultDisplaySettings, lines: [] });

  function open() {
    setView({
      address: `${window.location.pathname}${window.location.search}`,
      origin: window.location.origin,
      settings: currentSettings(),
      lines: summary?.() ?? [],
    });
    dialogRef.current?.showModal();
  }

  return (
    <>
      <button type="button" onClick={open}>
        {children}
      </button>
      <DialogShell dialogRef={dialogRef} title={strings.share.heading} wide>
        <ShareSection {...view} />
      </DialogShell>
    </>
  );
}
