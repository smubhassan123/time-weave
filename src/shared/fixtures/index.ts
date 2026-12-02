/** Public entry point of the fixtures module. Only `*.test.ts` files may import it. See README.md. */
export { fixtures, workedExamples } from './all-fixtures';
export { dateCases } from './date-cases';
export {
  calendarMeanings,
  normalizationStateMeanings,
  precisionMeanings,
  ruleKindMeanings,
} from './meanings';
export { correctnessMatrix } from './matrix';
export { editedInput, roleProperties, rulesOf } from './scenario';
export { unsupportedInputs } from './unsupported';
export type * from './types';
