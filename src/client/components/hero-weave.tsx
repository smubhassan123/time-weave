import styles from './hero-weave.module.css';

/**
 * The picture beside the home hero: a piece of the weave v2 storyline, turned so time runs left to
 * right, with three lives as lanes that meet in gilt knots at the events they shared. The paths
 * were drawn once from `layoutStoryline` (M84) on the test weave of Muḥammad ﷺ, Abū Bakr and ʿUmar
 * (`weave-v2/testing/release-one.ts`), from the Hijra to the death of Abū Bakr, so they meet only
 * where the canvas would. It is decoration, hidden from readers of the page.
 */
const THREADS = [
  { pigment: 1, d: 'M0 16H339.2' },
  {
    pigment: 2,
    d: 'M0 61H31.7C40.7 61 40.7 16 49.7 16C58.7 16 58.7 61 67.7 61H88.4C97.4 61 97.4 16 106.4 16C115.4 16 115.4 61 124.4 61H139.3C148.3 61 148.3 16 157.3 16C166.3 16 166.3 61 175.3 61H235.2C244.2 61 244.2 16 253.2 16C262.2 16 262.2 61 271.2 61H321.2C330.2 61 330.2 16 339.2 16C348.2 16 348.2 61 357.2 61H464.9',
  },
  {
    pigment: 3,
    d: 'M0 106H88.4C97.4 106 97.4 16 106.4 16C115.4 16 115.4 106 124.4 106H139.3C148.3 106 148.3 16 157.3 16C166.3 16 166.3 106 175.3 106H235.2C244.2 106 244.2 16 253.2 16C262.2 16 262.2 106 271.2 106H321.2C330.2 106 330.2 16 339.2 16C348.2 16 348.2 106 357.2 106H360.9C369.9 106 369.9 61 378.9 61C387.9 61 387.9 106 396.9 106H446.9C455.9 106 455.9 61 464.9 61C473.9 61 473.9 106 482.9 106H505',
  },
] as const;

/** The knots, in order: the Hijra, Badr, Uḥud, the conquest of Mecca, the death of the Prophet ﷺ, the caliphate, the death of Abū Bakr. */
const KNOTS = [
  [49.7, 16],
  [106.4, 16],
  [157.3, 16],
  [253.2, 16],
  [339.2, 16],
  [378.9, 61],
  [464.9, 61],
] as const;

const PIGMENT = [styles.p1, styles.p2, styles.p3];

export function HeroWeave() {
  return (
    <svg viewBox="0 0 505 122" className={styles.weave} aria-hidden="true">
      {THREADS.map(({ pigment, d }) => (
        <path key={pigment} d={d} className={[styles.thread, PIGMENT[pigment - 1]].join(' ')} />
      ))}
      {KNOTS.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="7" className={styles.knot} />
      ))}
    </svg>
  );
}
