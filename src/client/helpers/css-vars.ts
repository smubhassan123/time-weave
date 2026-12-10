import type { CSSProperties } from 'react';

/** CSS custom properties are not in `CSSProperties`; this is the one place that says so. */
export const vars = (values: Record<`--${string}`, string | number>): CSSProperties => values;
