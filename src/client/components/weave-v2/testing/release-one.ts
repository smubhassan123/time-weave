import type { ComparisonResponse } from '@/shared/model';

import { between, comparison, event, exact, id } from '../../weave/testing/builders';

/**
 * Test support: a weave like release 1's, of Muḥammad ﷺ, Abū Bakr and ʿUmar, written by hand from
 * the design's sketch (`docs/design/weave-v2/directions.html`, section 1b). Years are CE; the
 * builders count days from 1 Muharram 1 AH.
 */
const day = (year: number) => Math.round((year - 622.54) * 365.2425);
const around = (from: number, to: number) => between(day(from), day(to));
const on = (year: number) => exact(day(year));

/** The lives, by the number of their entity (`id(n)`), in lane order. */
const LIVES = { muhammad: 1, abuBakr: 2, umar: 3 } as const;

/** `[number, title, window, lives]`: the numbers of the lives that took part. */
const EVENTS = [
  [101, 'Birth of the Prophet', on(570.3), [1]],
  [102, 'Ḥilf al-Fuḍūl', around(589, 591), [1]],
  [103, 'Marriage to Khadījah', around(594, 596), [1]],
  [104, 'The first revelation', around(608, 610.8), [1]],
  [105, 'Abū Bakr accepts Islam', on(610.9), [1, 2]],
  [106, 'The call from Mount Ṣafā', around(611, 614), [1]],
  [107, 'Migration to Abyssinia', around(613, 616), [2]],
  [108, 'ʿUmar accepts Islam', around(613, 623), [1, 3]],
  [109, 'The Year of Sorrow', on(619.5), [1]],
  [110, 'The Night Journey', around(613, 623), [1, 2]],
  [111, 'The Hijra', on(622.7), [1, 2]],
  [112, 'Battle of Badr', on(624.2), [1, 2, 3]],
  [113, 'Battle of Uḥud', on(625.2), [1, 2, 3]],
  [114, 'Conquest of Mecca', on(630.05), [1, 2, 3]],
  [115, 'Death of the Prophet', on(632.45), [1, 2, 3]],
  [116, 'Abū Bakr becomes caliph', on(632.5), [2, 3]],
  [117, 'Death of Abū Bakr', on(634.6), [2, 3]],
  [118, 'Jerusalem surrenders', on(637.3), [3]],
  [119, 'Death of ʿUmar', on(644.8), [3]],
] as const;

/** The events a reader would call key, for the layout's `keyEventIds`. */
export const KEY_EVENTS = [104, 111, 112, 114, 115, 119].map(id);

const PERIODS = [
  [201, 'Before prophethood', 570, 610],
  [202, 'Meccan period', 610, 622.7],
  [203, 'Medinan period', 622.7, 632.45],
  [204, 'Caliphate', 632.46, 645],
] as const;

/** Release 1's weave of the first `lives` of the three, with its four periods. */
export function releaseOne(lives: 1 | 3): ComparisonResponse {
  const kept = EVENTS.filter(([, , , by]) => by.some((life) => life <= lives));
  return comparison({
    lives: [
      { n: LIVES.muhammad, born: on(570), died: on(632.45) },
      { n: LIVES.abuBakr, born: around(572, 574), died: on(634.6) },
      { n: LIVES.umar, born: around(583, 585), died: on(644.8) },
    ].slice(0, lives),
    events: kept.map(([n, title, start]) => event({ n, title, start })),
    parts: kept.flatMap(([n, , , by]) =>
      by.filter((life) => life <= lives).map((life) => [life, n] as const),
    ),
    periods: PERIODS.map(([n, title, from, to]) =>
      event({
        n,
        title,
        kind: 'duration',
        displayClass: 'period',
        start: between(day(from), day(from) + 1),
        end: between(day(to), day(to) + 1),
      }),
    ),
  });
}
