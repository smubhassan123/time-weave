import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { DRAWING_COLORS, DRAWING_SIZE, drawingSchema } from '@/shared/model';
import type { Drawing } from '@/shared/model';

import { drawingOfSvg, drawingToSvg, strokePath } from './drawing-svg';

const point = fc.tuple(
  fc.integer({ min: 0, max: DRAWING_SIZE.width }),
  fc.integer({ min: 0, max: DRAWING_SIZE.height }),
);
const drawings = fc.record({
  strokes: fc.array(
    fc.record({
      color: fc.constantFrom(...DRAWING_COLORS),
      points: fc.array(point, { minLength: 1, maxLength: 30 }),
    }),
    { minLength: 1, maxLength: 8 },
  ),
});

const SAMPLE: Drawing = {
  strokes: [
    {
      color: 'rubric',
      points: [
        [10, 20],
        [30, 40],
      ],
    },
    { color: 'ink', points: [[5, 5]] },
  ],
};

describe('the SVG of a drawing', () => {
  it('draws each stroke as a path in its own color', () => {
    const svg = drawingToSvg(SAMPLE);
    expect(svg).toContain('d="M10 20 L30 40"');
    expect(svg).toContain('stroke="#C2462B"');
    expect(svg).toContain('d="M5 5 L5 5"');
  });

  it('draws a single point as a dot', () => {
    expect(strokePath([[7, 9]])).toBe('M7 9 L7 9');
  });

  it('holds only a rectangle and paths, with no script, link, or outside reference', () => {
    fc.assert(
      fc.property(drawings, (drawing) => {
        const svg = drawingToSvg(drawing);
        const elements = [...svg.matchAll(/<([a-zA-Z][a-zA-Z0-9]*)/gu)].map((match) => match[1]);
        expect(new Set(elements)).toEqual(new Set(['svg', 'rect', 'path']));
        expect(svg).not.toMatch(/script|href|<image|<foreignObject|javascript:|on[a-z]+=/iu);
        expect(svg.match(/https?:\/\//gu)).toEqual(['http://']);
      }),
    );
  });

  it('carries its strokes, so "Edit drawing" reads back what was drawn', () => {
    fc.assert(
      fc.property(drawings, (drawing) => {
        expect(drawingOfSvg(drawingToSvg(drawing))).toEqual(drawing);
      }),
    );
  });

  it('is the same file for the same drawing', () => {
    expect(drawingToSvg(SAMPLE)).toBe(drawingToSvg(structuredClone(SAMPLE)));
  });

  it('reads no strokes from a file it did not make', () => {
    expect(drawingOfSvg('<svg xmlns="http://www.w3.org/2000/svg"></svg>')).toBeNull();
    expect(drawingOfSvg('<svg data-tw-drawing="not json"></svg>')).toBeNull();
    expect(drawingOfSvg('<svg data-tw-drawing="{&quot;strokes&quot;:[]}"></svg>')).toBeNull();
  });
});

describe('the drawing model', () => {
  it('refuses an unknown color, a point off the canvas, and a fractional point', () => {
    const stroke = (color: string, points: number[][]) => ({ strokes: [{ color, points }] });
    expect(drawingSchema.safeParse(stroke('red; fill:url(#x)', [[1, 1]])).success).toBe(false);
    expect(drawingSchema.safeParse(stroke('ink', [[DRAWING_SIZE.width + 1, 1]])).success).toBe(
      false,
    );
    expect(drawingSchema.safeParse(stroke('ink', [[1.5, 1]])).success).toBe(false);
    expect(drawingSchema.safeParse({ strokes: [] }).success).toBe(false);
  });
});
