'use client';

import { useState } from 'react';

import { fillTemplate, plural } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import controls from './form-controls.module.css';
import { SelectField } from './form-fields';
import styles from './path-editor.module.css';
import { hasStep, moveStep, moveStepTo, newStep, removeStep } from './path-form';
import type { StepDraft } from './path-form';
import { PathStepRow } from './path-step-row';
import type { NoteEditorProps } from './path-step-row';
import { lifespanEventOf, nameOfEntity, stepTitle, timelineEventIds } from './path-steps';
import type { PathWorld } from './path-steps';
import { datesOfStep, earlierNotes } from './path-timing';
import type { PathTimingState } from './use-path-timing';

const text = strings.author.path.editor;

/**
 * The steps of the path (W15): the rows in reading order, and the three ways to add to them: an
 * event, a birth or death of the person the path is read as, and everything on their timeline.
 * Every change hands the whole new list up; each step keeps its id however the order changes.
 */
export function PathStepsSection({
  steps,
  world,
  pathPerspectiveId,
  timing,
  openId,
  newItemId,
  noteFor,
  onOpen,
  onChange,
}: {
  readonly steps: readonly StepDraft[];
  readonly world: PathWorld;
  readonly pathPerspectiveId: string | null;
  readonly timing: PathTimingState;
  /** The step whose editor is open, if any. */
  readonly openId: string | null;
  readonly newItemId: () => string;
  readonly noteFor: (step: StepDraft) => NoteEditorProps;
  readonly onOpen: (itemId: string | null) => void;
  readonly onChange: (steps: readonly StepDraft[]) => void;
}) {
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [choice, setChoice] = useState('');
  const [lifespans, setLifespans] = useState(false);
  const [filled, setFilled] = useState<string | null>(null);

  const earlier = earlierNotes(steps, timing.timing);
  const pathName = nameOfEntity(world, pathPerspectiveId);
  const ready = timing.status === 'ready';
  const lifespanEvent =
    pathPerspectiveId === null ? null : lifespanEventOf(world, pathPerspectiveId);
  const addable = world.events.filter(
    (event) => event.lifespanOf === null && !hasStep(steps, event.id, null),
  );

  function add(added: StepDraft) {
    onChange([...steps, added]);
    setFilled(null);
  }

  function fill() {
    if (pathPerspectiveId === null) {
      return;
    }
    const ids = timelineEventIds(world, steps, pathPerspectiveId, timing.timing);
    if (ids.length > 0) {
      onChange([...steps, ...ids.map((id) => newStep(newItemId(), id, null))]);
    }
    setFilled(ids.length === 0 ? text.add.fillEmpty : plural(ids.length, text.add.fillDone));
  }

  function dragOf(step: StepDraft) {
    return {
      dragging: dragged === step.itemId,
      over: over === step.itemId && dragged !== step.itemId,
      onDragStart: (event: DragEvent) => {
        if (event.dataTransfer !== null) {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', step.itemId);
        }
        setDragged(step.itemId);
      },
      onDragOver: (event: DragEvent) => {
        if (dragged !== null) {
          event.preventDefault();
          setOver(step.itemId);
        }
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        if (dragged !== null) {
          onChange(
            moveStepTo(
              steps,
              dragged,
              steps.findIndex((other) => other.itemId === step.itemId),
            ),
          );
        }
        setDragged(null);
        setOver(null);
      },
      onDragEnd: () => {
        setDragged(null);
        setOver(null);
      },
    };
  }

  const timingNote =
    timing.status === 'ready'
      ? steps.some((step) => datesOfStep(timing.timing, step) === null)
        ? text.steps.timing.notReady
        : null
      : timing.status === 'loading'
        ? null
        : text.steps.timing[timing.status];

  return (
    <section aria-labelledby="steps-title" className={controls.card}>
      <h2 id="steps-title" className={controls.sectionTitle}>
        {text.steps.heading}
      </h2>
      {steps.length === 0 ? (
        <p className={controls.note}>{text.steps.empty}</p>
      ) : (
        <ol className={styles.steps}>
          {steps.map((step, index) => (
            <PathStepRow
              key={step.itemId}
              step={step}
              index={index}
              count={steps.length}
              world={world}
              pathPerspectiveId={pathPerspectiveId}
              dates={datesOfStep(timing.timing, step)}
              noDate={ready}
              earlierThan={earlier[index] ?? null}
              open={openId === step.itemId}
              drag={dragOf(step)}
              note={noteFor(step)}
              onToggle={() => {
                onOpen(openId === step.itemId ? null : step.itemId);
              }}
              onMove={(direction) => {
                onChange(moveStep(steps, step.itemId, direction));
              }}
              onRemove={() => {
                if (openId === step.itemId) {
                  onOpen(null);
                }
                onChange(removeStep(steps, step.itemId));
              }}
              onChange={(next) => {
                onChange(steps.map((other) => (other.itemId === next.itemId ? next : other)));
              }}
            />
          ))}
        </ol>
      )}
      {timingNote !== null && <p className={controls.note}>{timingNote}</p>}

      <div className={controls.actions}>
        <button
          type="button"
          className={controls.addButton}
          aria-expanded={adding}
          onClick={() => {
            setAdding(!adding);
          }}
        >
          {text.add.event}
        </button>
        <button
          type="button"
          className={controls.addButton}
          aria-expanded={lifespans}
          disabled={lifespanEvent === null}
          onClick={() => {
            setLifespans(!lifespans);
          }}
        >
          {pathName === null
            ? text.add.lifespanNone
            : fillTemplate(text.add.lifespan, { name: pathName })}
        </button>
        <button
          type="button"
          className={controls.addButton}
          disabled={pathPerspectiveId === null}
          onClick={fill}
        >
          {pathName === null ? text.add.fillNone : fillTemplate(text.add.fill, { name: pathName })}
        </button>
      </div>
      {pathPerspectiveId === null && (
        <p className={controls.note}>
          {text.add.lifespanNeed} {text.add.fillNeed}
        </p>
      )}
      {pathPerspectiveId !== null && <p className={controls.note}>{text.add.fillNote}</p>}
      {filled !== null && (
        <p role="status" className={controls.note}>
          {filled}
        </p>
      )}

      {adding && (
        <div className={styles.addRow}>
          <SelectField
            label={text.add.eventLabel}
            value={choice}
            options={[
              { value: '', label: text.add.choose },
              ...addable.map((event) => ({ value: event.id, label: event.title })),
            ]}
            onChange={setChoice}
          />
          <button
            type="button"
            className={controls.pillButton}
            disabled={choice === ''}
            onClick={() => {
              add(newStep(newItemId(), choice, null));
              setChoice('');
            }}
          >
            {text.add.addButton}
          </button>
        </div>
      )}
      {lifespans && pathPerspectiveId !== null && lifespanEvent !== null && (
        <div className={controls.actions}>
          {(['start', 'end'] as const).map((endpoint) => (
            <button
              key={endpoint}
              type="button"
              className={controls.pillButton}
              disabled={hasStep(steps, lifespanEvent, endpoint)}
              onClick={() => {
                add(newStep(newItemId(), lifespanEvent, endpoint));
              }}
            >
              {stepTitle(world, { eventId: lifespanEvent, endpoint })}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
