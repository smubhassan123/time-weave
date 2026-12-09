'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';

import { fillTemplate } from '@/shared/helpers';
import type { ChangeItem, Readiness, ReleasePin } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ConfirmSheet } from './confirm-sheet';
import { DiscardChangesSheet } from './discard-changes';
import styles from './editor-layout.module.css';
import controls from './form-controls.module.css';
import { releaseStateOf } from './readiness-state';
import type { ReleaseState } from './readiness-state';

const text = strings.author.readiness;
const unsavedText = strings.author.discardUnsaved;

/** The header's badge: where the item stands against the release readers see. */
export function ReadinessBadge({
  pin,
  readiness,
}: {
  readonly pin: ReleasePin | null;
  readonly readiness: Readiness;
}) {
  const state = releaseStateOf(pin, readiness);
  return (
    <span className={readiness === 'ready' ? styles.ready : styles.draft}>{text.badge[state]}</span>
  );
}

type Dialog = 'takeOff' | 'discard' | 'unsaved' | null;

/**
 * The readiness buttons of the five editors (M83), one for all of them: the buttons the item's
 * state offers, the confirms behind "Take off the site…", "Discard changes…" and "Discard unsaved
 * edits", and the note of which release readers see. Readiness is a field of the editor's form,
 * so the buttons change it with `onReadiness` and Save writes it, as before. An unsaved item
 * (`item` is `null`) only has its `newNote`.
 */
export function ReadinessControls({
  item,
  newNote,
  pin,
  readiness,
  onReadiness,
  unsaved,
  onResetForm,
  onDiscarded,
  children,
}: {
  readonly item: Pick<ChangeItem, 'type' | 'id' | 'title'> | null;
  readonly newNote: string;
  readonly pin: ReleasePin | null;
  readonly readiness: Readiness;
  readonly onReadiness: (readiness: Readiness) => void;
  /** The form differs from what was last saved. */
  readonly unsaved: boolean;
  /** Puts the form back to what was last saved. */
  readonly onResetForm: () => void;
  /** The item was put back to the release: the page loads it again. */
  readonly onDiscarded: () => void;
  /** Whatever else sits with the buttons, such as the preview link. */
  readonly children?: ReactNode;
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => {
    setDialog(null);
  };
  if (item === null) {
    return (
      <>
        <p className={controls.note}>{newNote}</p>
        {children}
      </>
    );
  }
  const state: ReleaseState = releaseStateOf(pin, readiness);
  const button = (label: string, onClick: () => void) => (
    <button type="button" className={controls.pillButton} onClick={onClick}>
      {label}
    </button>
  );
  const takeOff = button(text.takeOff, () => {
    setDialog('takeOff');
  });
  const discard = button(text.discardChanges, () => {
    setDialog('discard');
  });

  return (
    <>
      {state === 'draftNew' &&
        button(text.markReady, () => {
          onReadiness('ready');
        })}
      {state === 'readyNew' &&
        button(text.backToDraft, () => {
          onReadiness('draft');
        })}
      {state === 'published' && takeOff}
      {state === 'publishedChanges' && (
        <>
          {discard}
          {takeOff}
        </>
      )}
      {state === 'publishedDraft' && (
        <>
          {button(text.keepOn, () => {
            onReadiness('ready');
          })}
          {discard}
        </>
      )}
      {unsaved &&
        button(unsavedText.button, () => {
          setDialog('unsaved');
        })}
      {children}
      {pin !== null && (
        <p className={controls.note}>{fillTemplate(text.readers, { number: pin.release })}</p>
      )}
      {dialog === 'takeOff' && (
        <ConfirmSheet
          title={text.takeOffConfirm.title}
          keep={text.takeOffConfirm.keep}
          confirm={text.takeOffConfirm.confirm}
          onClose={close}
          onConfirm={() => {
            onReadiness('draft');
            close();
          }}
        >
          <p>{fillTemplate(text.takeOffConfirm.body, { title: item.title })}</p>
        </ConfirmSheet>
      )}
      {dialog === 'discard' && (
        <DiscardChangesSheet item={item} unsaved={unsaved} onClose={close} onDone={onDiscarded} />
      )}
      {dialog === 'unsaved' && (
        <ConfirmSheet
          title={unsavedText.title}
          keep={unsavedText.keep}
          confirm={unsavedText.confirm}
          onClose={close}
          onConfirm={() => {
            onResetForm();
            close();
          }}
        >
          <p>{unsavedText.body}</p>
        </ConfirmSheet>
      )}
    </>
  );
}
