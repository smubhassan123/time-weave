'use client';

import { useEffect, useMemo, useRef } from 'react';

import { RichText } from '@/client/components/rich-text';
import { previewHtmlOrNull } from '@/client/components/rich-text-editor/text-summary';
import type { TextWorld } from '@/client/components/rich-text-editor/text-summary';
import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import styles from './aside.module.css';
import pathStyles from './path-editor.module.css';
import type { StepDraft } from './path-form';
import { previewOfStep } from './path-steps';
import type { PathWorld } from './path-steps';

const text = strings.author.path.editor.aside.preview;
const broken = strings.author.path.editor.steps.noteBroken;

/**
 * "Step N as readers will see it" (W15): the open step's note, then the part of whoever it is
 * read as, built from what is on this page. Links lead nowhere from here.
 */
export function PathStepPreview({
  step,
  number,
  readAs,
  world,
  textWorld,
}: {
  /** The open step, or `null` when none is open. */
  readonly step: StepDraft | null;
  /** The step's place in the path, from 1. */
  readonly number: number;
  /** Whose eyes the step is read through: the step's own, else the path's. */
  readonly readAs: string | null;
  readonly world: PathWorld;
  readonly textWorld: TextWorld;
}) {
  const note = step?.note ?? null;
  const noteHtml = useMemo(
    () => (note === null ? null : previewHtmlOrNull(note.doc, textWorld)),
    [note, textWorld],
  );
  const section = useRef<HTMLElement>(null);
  const shown = step !== null;
  useEffect(() => {
    const element = section.current;
    if (element === null) {
      return;
    }
    const stop = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a') !== null) {
        event.preventDefault();
      }
    };
    element.addEventListener('click', stop);
    return () => {
      element.removeEventListener('click', stop);
    };
  }, [shown]);
  if (step === null) {
    return (
      <section className={styles.card}>
        <p className={styles.body}>{text.empty}</p>
      </section>
    );
  }
  const preview = previewOfStep(world, step, readAs);
  return (
    <section
      ref={section}
      className={styles.card}
      aria-label={fillTemplate(text.heading, { number })}
    >
      <h3 className={styles.title}>{fillTemplate(text.heading, { number })}</h3>
      <p className={styles.body}>
        <strong>{preview.title}</strong>
      </p>
      {step.note !== null &&
        (noteHtml === null ? (
          <p className={styles.note}>{broken}</p>
        ) : (
          <RichText html={noteHtml} />
        ))}
      {preview.kind === 'lifespan' ? (
        <p className={styles.note}>
          {fillTemplate(text.lifespan, { name: preview.name ?? preview.title })}
        </p>
      ) : (
        <>
          <p className={styles.note}>
            {preview.name === null
              ? text.noPerspective
              : fillTemplate(text.titleAs, { name: preview.name })}
          </p>
          {preview.name !== null && preview.own.length === 0 && (
            <p className={styles.note}>{fillTemplate(text.noPart, { name: preview.name })}</p>
          )}
          {preview.name !== null && preview.own.length > 0 && (
            <ul className={pathStyles.previewParts}>
              {preview.own.map((part) => (
                <li key={`${part.entityId}-${part.roleLabel}-${part.headline ?? ''}`}>
                  <strong>
                    {fillTemplate(text.part, { name: preview.name ?? '', role: part.roleLabel })}
                  </strong>
                  {part.headline !== null && <div>{part.headline}</div>}
                  {part.text !== null && <div>{part.text}</div>}
                </li>
              ))}
            </ul>
          )}
          <p className={styles.note}>{text.note}</p>
        </>
      )}
    </section>
  );
}
