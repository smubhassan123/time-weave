import { describe, expect, it } from 'vitest';

import { geometryOf } from './line-geometry';

describe('geometryOf', () => {
  // A scroller whose top is at 100 on the screen, with 80px of headers above the canvas, and the
  // line 160px down the view (screen 260).
  const at = (scrollTop: number) =>
    geometryOf({ scroller: 100, plane: 100 + 80 - scrollTop, line: 260, scrollTop });

  it('says where in the canvas the line is, whatever the scroll', () => {
    expect(at(0).line).toBe(80);
    expect(at(500).line).toBe(580);
  });

  it('gives the scroll position that puts a place on the line, and never scrolls above the top', () => {
    const geometry = at(300);
    expect(geometry.scrollTopFor(1000)).toBe(920);
    // Putting the place the line is on at the line is where the scroller already is.
    expect(geometry.scrollTopFor(geometry.line)).toBe(300);
    expect(geometry.scrollTopFor(10)).toBe(0);
  });
});
