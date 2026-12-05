import { escapeHtml } from '@/shared/helpers';
import { DRAWING_SIZE, drawingSchema } from '@/shared/model';
import type { Drawing, DrawingColor } from '@/shared/model';

/**
 * A drawing as a file (plan 7.9, "Drawings"; 13.1). The SVG is built here from the stroke
 * model, and from nothing else: every number is an integer from a validated drawing and every
 * color a fixed value, so the file holds no script, embedded content, or outside reference by
 * construction and needs no sanitizer. The strokes travel in one attribute, so "Edit drawing"
 * can read them back.
 */

/** The design's tokens (docs/design/README.md) the pen colors are named after. */
export const DRAWING_INKS: Readonly<Record<DrawingColor, string>> = {
  ink: '#2A2420',
  rubric: '#C2462B',
  blue: '#34548F',
  green: '#2F7466',
  ochre: '#946A1E',
};

/** The width of every stroke, in drawing units. */
export const STROKE_WIDTH = 3;

const ATTRIBUTE = 'data-tw-drawing';

/** The path of a stroke. A single point is a zero-length line, which the round cap draws as a dot. */
export function strokePath(points: Drawing['strokes'][number]['points']): string {
  const [first, ...rest] = points;
  if (first === undefined) {
    return '';
  }
  const lines = (rest.length === 0 ? [first] : rest).map(([x, y]) => `L${String(x)} ${String(y)}`);
  return `M${String(first[0])} ${String(first[1])} ${lines.join(' ')}`;
}

/** The SVG file of a drawing, on a white page so it reads on the light and the dark appearance. */
export function drawingToSvg(drawing: Drawing): string {
  const { width, height } = DRAWING_SIZE;
  const paths = drawing.strokes
    .map(
      ({ color, points }) =>
        `<path d="${strokePath(points)}" fill="none" stroke="${DRAWING_INKS[color]}" stroke-width="${String(STROKE_WIDTH)}" stroke-linecap="round" stroke-linejoin="round"/>`,
    )
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(width)} ${String(height)}" ` +
    `width="${String(width)}" height="${String(height)}" ${ATTRIBUTE}="${escapeHtml(JSON.stringify(drawing))}">` +
    `<rect width="${String(width)}" height="${String(height)}" fill="#FFFFFF"/>${paths}</svg>`
  );
}

const UNESCAPES: Readonly<Record<string, string>> = {
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&amp;': '&',
};

/** The strokes a drawing's SVG carries, or `null` when the file is not one `drawingToSvg` made. */
export function drawingOfSvg(svg: string): Drawing | null {
  const match = new RegExp(` ${ATTRIBUTE}="([^"]*)"`, 'u').exec(svg);
  if (match?.[1] === undefined) {
    return null;
  }
  try {
    const json = match[1].replace(
      /&(?:lt|gt|quot|#39|amp);/gu,
      (entity) => UNESCAPES[entity] ?? entity,
    );
    const parsed = drawingSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
