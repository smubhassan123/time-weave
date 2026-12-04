'use client';

import { useEffect, useMemo, useRef } from 'react';

import { ArabicText } from '@/client/components/arabic-text';
import { DateLabel } from '@/client/components/date-label';
import { RichText } from '@/client/components/rich-text';
import type { RichTextFieldEditorProps } from '@/client/components/rich-text-editor/rich-text-field-editor';
import { previewHtmlOrNull } from '@/client/components/rich-text-editor/text-summary';
import type { TextWorld } from '@/client/components/rich-text-editor/text-summary';
import type { DateWords } from '@/shared/calendar';
import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import controls from './form-controls.module.css';
import { SelectField } from './form-fields';
import styles from './path-editor.module.css';
import type { StepDraft } from './path-form';
import { PathNoteEditor } from './path-note-editor';
import { nameOfEntity, stepTitle, stepTitleAr } from './path-steps';
import type { PathWorld } from './path-steps';

const text = strings.author.path.editor.steps;

/** What a row needs to take part in dragging the steps into another order. */
export interface StepDrag {
  readonly dragging: boolean;
  readonly over: boolean;
  readonly onDragStart: (event: DragEvent) => void;
  readonly onDragOver: (event: DragEvent) => void;
  readonly onDrop: (event: DragEvent) => void;
  readonly onDragEnd: () => void;
}

/** Wires a row's drag events by hand: a list item and a grip are not controls to put handlers on. */
function useDragListeners(drag: StepDrag) {
  const row = useRef<HTMLLIElement>(null);
  const handle = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const rowElement = row.current;
    const handleElement = handle.current;
    if (rowElement === null || handleElement === null) {
      return;
    }
    rowElement.addEventListener('dragover', drag.onDragOver);
    rowElement.addEventListener('drop', drag.onDrop);
    handleElement.addEventListener('dragstart', drag.onDragStart);
    handleElement.addEventListener('dragend', drag.onDragEnd);
    return () => {
      rowElement.removeEventListener('dragover', drag.onDragOver);
      rowElement.removeEventListener('drop', drag.onDrop);
      handleElement.removeEventListener('dragstart', drag.onDragStart);
      handleElement.removeEventListener('dragend', drag.onDragEnd);
    };
  }, [drag]);
  return [row, handle] as const;
}

/** What the open step's note editor is given: the note as saved, and where its working copy is kept. */
export type NoteEditorProps = Pick<
  RichTextFieldEditorProps<'pathNote'>,
  'people' | 'events' | 'sources' | 'fullScreenContext'
> & {
  readonly saved: StepDraft['note'];
  /** The revision the saved step is at; `null` for a step that is not saved yet. */
  readonly revision: number | null;
  /** True when the note opens showing text the author last left unsaved. */
  readonly restored: boolean;
  readonly problem: string | null;
  readonly onProblem: (message: string | null) => void;
};

/**
 * One step of the path (W15): its number and title, when it happened, whose eyes it is read
 * through, the note above it, and the buttons that move, edit, and remove it. Dragging by the
 * grip does what Move up and Move down do with a keyboard.
 */
export function PathStepRow({
  step,
  index,
  count,
  world,
  pathPerspectiveId,
  dates,
  noDate,
  earlierThan,
  open,
  drag,
  note,
  onToggle,
  onMove,
  onRemove,
  onChange,
}: {
  readonly step: StepDraft;
  /** From 0. */
  readonly index: number;
  readonly count: number;
  readonly world: PathWorld;
  readonly pathPerspectiveId: string | null;
  /** When it happened, or `null` when the rules do not say. */
  readonly dates: DateWords | null;
  /** Whether to say so when there are no dates (not while they are still being read). */
  readonly noDate: boolean;
  /** The number of the step before it that this one is surely earlier in time than. */
  readonly earlierThan: number | null;
  readonly open: boolean;
  readonly drag: StepDrag;
  readonly note: NoteEditorProps;
  readonly onToggle: () => void;
  readonly onMove: (direction: 'up' | 'down') => void;
  readonly onRemove: () => void;
  readonly onChange: (step: StepDraft) => void;
}) {
  const number = index + 1;
  const title = stepTitle(world, step);
  const titleAr = stepTitleAr(world, step);
  const readAs = nameOfEntity(world, step.perspectiveEntityId);
  const pathName = nameOfEntity(world, pathPerspectiveId);
  const textWorld: TextWorld = useMemo(
    () => ({ people: note.people, events: note.events, sources: note.sources }),
    [note.people, note.events, note.sources],
  );
  const noteHtml = useMemo(
    () => (step.note === null ? null : previewHtmlOrNull(step.note.doc, textWorld)),
    [step.note, textWorld],
  );
  const [rowRef, handleRef] = useDragListeners(drag);

  return (
    <li ref={rowRef} className={styles.step} data-dragging={drag.dragging} data-over={drag.over}>
      <div className={styles.stepHead}>
        <span
          ref={handleRef}
          className={styles.handle}
          draggable
          role="img"
          aria-label={fillTemplate(text.dragLabel, { number })}
        >
          ⠿
        </span>
        <span className={styles.number}>{fillTemplate(text.step, { number })}</span>
        <div className={styles.stepBody}>
          <span className={styles.stepTitle}>
            {titleAr === null ? null : (
              <>
                <ArabicText>{titleAr}</ArabicText>{' '}
              </>
            )}
            {title}
          </span>
          <span className={styles.stepMeta}>
            {dates === null ? (
              noDate && <span>{text.noDate}</span>
            ) : (
              <DateLabel ah={dates.ah} ce={dates.ce} />
            )}
            {readAs !== null && <span>{fillTemplate(text.asPerson, { name: readAs })}</span>}
          </span>
          {earlierThan !== null && (
            <span className={[styles.stepMeta, styles.warning].join(' ')}>
              {fillTemplate(text.earlier, { number: earlierThan })}
            </span>
          )}
          {step.note !== null && !open && (
            <div className={styles.notePreview}>
              {noteHtml === null ? <span>{text.noteBroken}</span> : <RichText html={noteHtml} />}
            </div>
          )}
        </div>
      </div>
      <div className={controls.actions}>
        <button
          type="button"
          className={controls.pillButton}
          aria-expanded={open}
          aria-label={fillTemplate(open ? text.doneLabel : text.editLabel, { number })}
          disabled={open && note.problem !== null}
          onClick={onToggle}
        >
          {open ? text.done : text.edit}
        </button>
        <button
          type="button"
          className={controls.pillButton}
          aria-label={fillTemplate(text.moveUpLabel, { number })}
          disabled={index === 0}
          onClick={() => {
            onMove('up');
          }}
        >
          {text.moveUp}
        </button>
        <button
          type="button"
          className={controls.pillButton}
          aria-label={fillTemplate(text.moveDownLabel, { number })}
          disabled={index === count - 1}
          onClick={() => {
            onMove('down');
          }}
        >
          {text.moveDown}
        </button>
        <button
          type="button"
          className={controls.pillButton}
          aria-label={fillTemplate(text.removeLabel, { number })}
          onClick={onRemove}
        >
          {text.remove}
        </button>
      </div>
      {open && (
        <div className={styles.editPanel}>
          <SelectField
            label={text.perspective}
            value={step.perspectiveEntityId ?? ''}
            options={[
              {
                value: '',
                label:
                  pathName === null
                    ? text.perspectiveNone
                    : fillTemplate(text.perspectivePath, { name: pathName }),
              },
              ...world.entities.map((entity) => ({
                value: entity.id,
                label: entity.displayName,
              })),
            ]}
            onChange={(entityId) => {
              onChange({ ...step, perspectiveEntityId: entityId === '' ? null : entityId });
            }}
          />
          <PathNoteEditor
            label={fillTemplate(text.note, { number })}
            value={step.note}
            saved={note.saved}
            onChange={(next) => {
              onChange({ ...step, note: next });
            }}
            onProblem={note.onProblem}
            people={note.people}
            events={note.events}
            sources={note.sources}
            addPerson={null}
            workingCopy={
              note.revision === null
                ? null
                : {
                    targetType: 'reading_path_item',
                    targetId: step.itemId,
                    field: 'narrative',
                    baseRevision: note.revision,
                  }
            }
            restored={note.restored}
            fullScreenContext={note.fullScreenContext}
          />
          <span className={controls.note}>{text.noteHelp}</span>
        </div>
      )}
    </li>
  );
}
