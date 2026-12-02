import { moduleBoundaries } from './module-boundaries.mjs';

export const timeWeavePlugin = {
  meta: { name: 'time-weave' },
  rules: { 'module-boundaries': moduleBoundaries },
};
