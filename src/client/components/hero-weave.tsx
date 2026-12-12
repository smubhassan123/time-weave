import { useId } from 'react';

import { strings } from '@/shared/strings';

import styles from './hero-weave.module.css';

/**
 * The picture beside the home hero: a piece of the weave v2 storyline, turned so time runs left to
 * right, with three lives as lanes. The lanes meet in gilt knots at the events the lives shared, as
 * the canvas draws them, and a life's own events are dots on its lane; dotted lines part the
 * periods. Rows and knots were taken once from `layoutStoryline` (M84) on the test weave of
 * Muḥammad ﷺ, Abū Bakr and ʿUmar (`weave-v2/testing/release-one.ts`), from ʿUmar accepting Islam to
 * his death, so the lanes meet only where the canvas would. It is decoration, hidden from readers.
 */
const WIDTH = 500;
const HEIGHT = 132;

const THREADS = [
  { className: styles.p1, d: 'M0 34H305' },
  {
    className: styles.p2,
    d: 'M0 74H33.5C38.5 74 38.5 34 43.5 34C48.5 34 48.5 74 53.5 74H138.9C143.9 74 143.9 34 148.9 34C153.9 34 153.9 74 158.9 74H169.5C174.5 74 174.5 34 179.5 34C184.5 34 184.5 74 189.5 74H196.9C201.9 74 201.9 34 206.9 34C211.9 34 211.9 74 216.9 74H248.6C253.6 74 253.6 34 258.6 34C263.6 34 263.6 74 268.6 74H295C300 74 300 34 305 34C310 34 310 74 315 74H372.8',
  },
  {
    className: styles.p3,
    d: 'M0 114H12.4C17.4 114 17.4 34 22.4 34C27.4 34 27.4 114 32.4 114H169.5C174.5 114 174.5 34 179.5 34C184.5 34 184.5 114 189.5 114H196.9C201.9 114 201.9 34 206.9 34C211.9 34 211.9 114 216.9 114H248.6C253.6 114 253.6 34 258.6 34C263.6 34 263.6 114 268.6 114H295C300 114 300 34 305 34C310 34 310 114 315 114H316.4C321.4 114 321.4 74 326.4 74C331.4 74 331.4 114 336.4 114H362.8C367.8 114 367.8 74 372.8 74C377.8 74 377.8 114 382.8 114H478.2',
  },
];

/**
 * A life's own events, on its own lane. The test weave has few of Abū Bakr's and ʿUmar's, so six
 * of theirs are added by hand, each placed by its year between the rows around it.
 */
const DOTS = [
  { className: styles.p2, x: 72.7, y: 74 }, // Abū Bakr frees Bilāl
  { className: styles.p1, x: 102.5, y: 34 }, // The Year of Sorrow
  { className: styles.p3, x: 128.6, y: 114 }, // ʿUmar migrates to Medina
  { className: styles.p2, x: 280, y: 74 }, // Abū Bakr leads the Hajj
  { className: styles.p2, x: 349.4, y: 74 }, // The Ridda wars
  { className: styles.p3, x: 395.7, y: 114 }, // Battle of al-Qādisiyya
  { className: styles.p3, x: 419.1, y: 114 }, // Jerusalem surrenders
  { className: styles.p3, x: 449.3, y: 114 }, // The Hijri calendar begins
  { className: styles.p3, x: 478.2, y: 114 }, // Death of ʿUmar
];

/** The shared events, where the lanes meet. */
const KNOTS = [
  [22.4, 34], // ʿUmar accepts Islam
  [43.5, 34], // The Night Journey
  [148.9, 34], // The Hijra
  [179.5, 34], // Battle of Badr
  [206.9, 34], // Battle of Uḥud
  [258.6, 34], // Conquest of Mecca
  [305, 34], // Death of the Prophet
  [326.4, 74], // Abū Bakr becomes caliph
  [372.8, 74], // Death of Abū Bakr
] as const;

/** Where the Medinan period and the Caliphate begin, and where each period's name starts. */
const BOUNDARIES = [136.9, 315.7];
const LABEL_X = [14, 144.9, 323.7];

export function HeroWeave() {
  const fade = useId();
  return (
    <svg
      viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
      className={styles.weave}
      aria-hidden="true"
    >
      {BOUNDARIES.map((x) => (
        <line key={x} x1={x} y1="6" x2={x} y2={HEIGHT - 4} className={styles.boundary} />
      ))}
      {strings.home.weavePeriods.map((name, at) => (
        <text key={name} x={LABEL_X[at]} y="14" className={styles.period}>
          {name}
        </text>
      ))}
      <defs>
        {/* The lanes run on past the left edge, so they fade in there instead of starting short. */}
        <linearGradient id={`${fade}-ramp`} x2={WIDTH} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="black" />
          <stop offset="0.06" stopColor="white" />
        </linearGradient>
        <mask id={fade}>
          <rect width={WIDTH} height={HEIGHT} fill={`url(#${fade}-ramp)`} />
        </mask>
      </defs>
      <g mask={`url(#${fade})`}>
        {THREADS.map(({ className, d }) => (
          <path key={d} d={d} className={[styles.thread, className].join(' ')} />
        ))}
        {DOTS.map(({ className, x, y }) => (
          <circle
            key={`${String(x)},${String(y)}`}
            cx={x}
            cy={y}
            r="4.5"
            className={[styles.dot, className].join(' ')}
          />
        ))}
        {KNOTS.map(([x, y]) => (
          <circle key={`${String(x)},${String(y)}`} cx={x} cy={y} r="6.5" className={styles.knot} />
        ))}
      </g>
    </svg>
  );
}
