/**
 * A run of Arabic script, including the spaces between its words: one phrase, isolated as a
 * whole so the punctuation and numbers around it keep their place (plan 10.9). The renderer
 * and the editor both find phrases here, so what the author sees isolated is what readers get.
 */
const ARABIC_WORD = String.raw`[\p{Script_Extensions=Arabic}\u200c\u200d]+`;
const ARABIC_RUN = new RegExp(String.raw`${ARABIC_WORD}(?:[ \u00a0]+${ARABIC_WORD})*`, 'gu');

export interface TextRun {
  readonly start: number;
  readonly end: number;
}

/** The Arabic phrases of a text, in order, as offsets into it. */
export function arabicRuns(text: string): TextRun[] {
  return [...text.matchAll(ARABIC_RUN)].map((run) => ({
    start: run.index,
    end: run.index + run[0].length,
  }));
}
