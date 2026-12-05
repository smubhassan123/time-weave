'use client';

import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';

import { authorApi } from '@/client/api/author-api';
import { DRAWING_INKS, STROKE_WIDTH, strokePath } from '@/shared/authoring';
import { fillTemplate } from '@/shared/helpers';
import { DRAWING_COLORS, DRAWING_SIZE, MAX_POINTS_PER_STROKE, MAX_STROKES } from '@/shared/model';
import type { AssetSummary, Drawing, DrawingColor } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './rich-text-editor.module.css';

const text = strings.richTextEditor.drawing;

type Stroke = Drawing['strokes'][number];

/** A point of the pointer on the canvas, in drawing units, kept inside it. */
function pointOf(event: PointerEvent<SVGSVGElement>): Stroke['points'][number] {
  const box = event.currentTarget.getBoundingClientRect();
  const clamp = (value: number, max: number) => Math.min(max, Math.max(0, Math.round(value)));
  return [
    clamp(((event.clientX - box.left) / (box.width || 1)) * DRAWING_SIZE.width, DRAWING_SIZE.width),
    clamp(
      ((event.clientY - box.top) / (box.height || 1)) * DRAWING_SIZE.height,
      DRAWING_SIZE.height,
    ),
  ];
}

/**
 * The drawing tool (plan 7.9, "Drawings"): freehand strokes on a fixed canvas in five pen
 * colors. Saving sends the strokes, and the server builds the SVG from them; a drawing that was
 * opened to edit is saved as a new asset and the old one is kept. Every action is a button, and
 * Escape cancels.
 */
export function DrawingTool({
  initial,
  onSaved,
  onCancel,
}: {
  /** The strokes of the drawing being edited, or `null` for a new one. */
  readonly initial: Drawing | null;
  readonly onSaved: (asset: AssetSummary) => void;
  readonly onCancel: () => void;
}) {
  const [strokes, setStrokes] = useState<readonly Stroke[]>(initial?.strokes ?? []);
  const [color, setColor] = useState<DrawingColor>('ink');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The stroke being drawn, if the pointer is down.
  const drawing = useRef(false);

  function begin(event: PointerEvent<SVGSVGElement>) {
    if (strokes.length >= MAX_STROKES) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    setProblem(null);
    setStrokes((current) => [...current, { color, points: [pointOf(event)] }]);
  }

  function extend(event: PointerEvent<SVGSVGElement>) {
    if (!drawing.current) {
      return;
    }
    const point = pointOf(event);
    setStrokes((current) => {
      const last = current[current.length - 1];
      const previous = last?.points[last.points.length - 1];
      if (
        last === undefined ||
        last.points.length >= MAX_POINTS_PER_STROKE ||
        (previous?.[0] === point[0] && previous[1] === point[1])
      ) {
        return current;
      }
      return [...current.slice(0, -1), { ...last, points: [...last.points, point] }];
    });
  }

  function end() {
    drawing.current = false;
  }

  async function save() {
    if (strokes.length === 0) {
      setProblem(text.empty);
      return;
    }
    setSaving(true);
    const result = await authorApi.saveDrawing({ strokes: [...strokes] });
    setSaving(false);
    if (result.ok) {
      onSaved(result.data.asset);
    } else {
      setProblem(fillTemplate(text.saveFailed, { message: result.error.message }));
    }
  }

  // Escape cancels, from anywhere in the dialog.
  useEffect(() => {
    const cancel = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };
    document.addEventListener('keydown', cancel);
    return () => {
      document.removeEventListener('keydown', cancel);
    };
  }, [onCancel]);

  return (
    <div className={styles.drawingBackdrop}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawing-title"
        className={styles.drawingDialog}
      >
        <h2 id="drawing-title" className={styles.drawingTitle}>
          {text.heading}
        </h2>
        <svg
          role="img"
          aria-label={text.canvas}
          viewBox={`0 0 ${String(DRAWING_SIZE.width)} ${String(DRAWING_SIZE.height)}`}
          className={styles.drawingCanvas}
          onPointerDown={begin}
          onPointerMove={extend}
          onPointerUp={end}
          onPointerCancel={end}
        >
          <rect width={DRAWING_SIZE.width} height={DRAWING_SIZE.height} fill="#FFFFFF" />
          {strokes.map((stroke, index) => (
            <path
              key={index}
              d={strokePath(stroke.points)}
              fill="none"
              stroke={DRAWING_INKS[stroke.color]}
              strokeWidth={STROKE_WIDTH}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </svg>
        <div role="group" aria-label={text.colors} className={styles.drawingColors}>
          {DRAWING_COLORS.map((name) => (
            <button
              key={name}
              type="button"
              className={styles.drawingColor}
              aria-pressed={color === name}
              aria-label={text.colorNames[name]}
              title={text.colorNames[name]}
              style={{ backgroundColor: DRAWING_INKS[name] }}
              onClick={() => {
                setColor(name);
              }}
            />
          ))}
          <span className={styles.spacer} />
          <button
            type="button"
            className={styles.mediaButton}
            disabled={strokes.length === 0}
            onClick={() => {
              setStrokes((current) => current.slice(0, -1));
            }}
          >
            {text.undo}
          </button>
          <button
            type="button"
            className={styles.mediaButton}
            disabled={strokes.length === 0}
            onClick={() => {
              setStrokes([]);
            }}
          >
            {text.clear}
          </button>
        </div>
        <p className={styles.mediaNote}>{text.note}</p>
        {problem !== null && (
          <p role="alert" className={styles.problem}>
            {problem}
          </p>
        )}
        <div className={styles.drawingActions}>
          <button type="button" className={styles.mediaButton} onClick={onCancel}>
            {text.cancel}
          </button>
          <button
            type="button"
            className={styles.mediaButtonPrimary}
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? text.saving : text.save}
          </button>
        </div>
      </div>
    </div>
  );
}
