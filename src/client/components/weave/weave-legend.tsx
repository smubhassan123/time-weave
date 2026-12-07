import { CE_LEGEND } from '@/shared/calendar';
import { strings } from '@/shared/strings';

import type { WeaveLayout } from './layout';
import type { MarkShape } from './marks';
import styles from './weave-canvas.module.css';

const text = strings.weave;

/** Every entry the legend can show: the shapes of the marks, and what the layout adds to them. */
export const LEGEND_KEYS = [
  'known-day',
  'known-period',
  'between',
  'after',
  'before',
  'span',
  'uncertain-span',
  'life',
  'continues',
  'shared',
  'wide',
  'period',
  'undated',
  'approximate',
  'pending',
  'passage',
  'band-mark',
  'band-era',
] as const;
export type LegendKey = (typeof LEGEND_KEYS)[number];

/** The legend entries for what is on this canvas, in the order of the design board. */
export function legendKeysOf(
  layout: WeaveLayout,
  lives: readonly { readonly undated: number }[],
  /** Some mark that is drawn is of an event with a passage tied to it. */
  tagged = false,
): readonly LegendKey[] {
  const marks = [
    ...layout.marks.map(({ mark }) => mark),
    ...layout.lanes.flatMap(({ thread }) => (thread === null ? [] : [thread.mark])),
  ];
  const shapes = new Set<MarkShape | 'shared' | 'wide'>(marks.map(({ shape }) => shape));
  if (layout.stitches.length > 0) {
    shapes.add('shared');
  }
  if (layout.marks.some(({ wide }) => wide)) {
    shapes.add('wide');
  }
  if (layout.washes.length > 0) {
    shapes.add('period');
  }
  if (lives.some(({ undated }) => undated > 0)) {
    shapes.add('undated');
  }
  const present = new Set<LegendKey>(shapes);
  if (marks.some(({ approximate }) => approximate.length > 0)) {
    present.add('approximate');
  }
  if (marks.some(({ pending }) => pending.length > 0)) {
    present.add('pending');
  }
  if (tagged) {
    present.add('passage');
  }
  if (layout.bands.some((band) => band.marks.length > 0 || band.groups.length > 0)) {
    present.add('band-mark');
  }
  if (layout.bands.some((band) => band.spans.length > 0)) {
    present.add('band-era');
  }
  return LEGEND_KEYS.filter((key) => present.has(key));
}

const cls = (...names: (string | undefined)[]) =>
  names.filter((name) => name !== undefined).join(' ');

/** What can be drawn as a sample: the legend's entries, and the reading line (which is always on the canvas). */
export type SampleKey = LegendKey | 'reading-line';

/** A small drawing of the mark, made of the same pieces as the canvas. */
function Sample({ keyName }: { keyName: SampleKey }) {
  const mark = (...names: (string | undefined)[]) => cls(styles.mark, ...names);
  switch (keyName) {
    case 'known-day':
      return <span className={mark(styles.knownDay)} />;
    case 'known-period':
      return <span className={mark(styles.knownPeriod)} />;
    case 'between':
      return <span className={mark(styles.between)} />;
    case 'after':
      return <span className={mark(styles.after, styles.openBottom)} />;
    case 'before':
      return <span className={mark(styles.before, styles.openTop)} />;
    case 'span':
      return <span className={mark(styles.span)} />;
    case 'uncertain-span':
      return (
        <span className={mark(styles.uncertainSpan)}>
          <span className={styles.hatch} style={{ top: 0, height: 8 }} />
          <span className={styles.core} style={{ top: 8, height: 8 }} />
          <span className={styles.hatch} style={{ top: 16, height: 8 }} />
        </span>
      );
    case 'life':
      return <span className={cls(styles.thread, styles.threadDashed)} />;
    case 'continues':
      return <span className={cls(styles.thread, styles.openBottom)} />;
    case 'shared':
      return <span className={mark(styles.knownDay, styles.shared)} />;
    case 'wide':
      return <span className={mark(styles.bracket)} />;
    case 'period':
      return <span className={cls(styles.wash, styles.washSample)} />;
    case 'undated':
      return <span className={styles.undated} />;
    case 'approximate':
      return <span className={styles.badge}>{text.badge.approximate}</span>;
    case 'pending':
      return <span className={styles.pendingBadge}>{text.badge.pending}</span>;
    case 'passage':
      return (
        <span className={mark(styles.knownDay)}>
          <svg className={styles.passageMark} viewBox="0 0 10 8">
            <path d="M1 1.5C3 .8 4.3 1 5 1.8 5.7 1 7 .8 9 1.5V7C7 6.3 5.7 6.5 5 7.2 4.3 6.5 3 6.3 1 7Z" />
          </svg>
        </span>
      );
    case 'band-mark':
      return <span className={mark(styles.knownDay, styles.bandMark)} />;
    case 'band-era':
      return <span className={styles.bandSpan} />;
    case 'reading-line':
      return <span className={styles.line} />;
  }
}

/**
 * One row of a legend: the drawings of the mark (more than one where a row explains a pair, such
 * as "after or before") beside its name and what it means. The drawings are decoration, since
 * the words say the same. The weave's legend and the "How dates work" page both draw it.
 */
export function LegendItem({
  samples,
  name,
  text: words,
}: {
  samples: readonly SampleKey[];
  name: string;
  text: string;
}) {
  return (
    <li className={styles.legendItem}>
      {samples.map((key) => (
        <span key={key} className={styles.sample} aria-hidden="true">
          <Sample keyName={key} />
        </span>
      ))}
      <span>
        <b>{name}</b> <span className={styles.legendText}>{words}</span>
      </span>
    </li>
  );
}

/**
 * The legend of the marks on this canvas (the `Main` board's legend), a disclosure in the View
 * menu. Only the marks in use are listed, each in words as well as drawn, and the line that says
 * what the CE dates are.
 */
export function WeaveLegend({
  layout,
  lives,
  tagged,
}: {
  layout: WeaveLayout;
  lives: readonly { readonly undated: number }[];
  tagged: boolean;
}) {
  const keys = legendKeysOf(layout, lives, tagged);
  if (keys.length === 0) {
    return null;
  }
  return (
    <details className={styles.legend}>
      <summary>{text.legend.heading}</summary>
      <ul className={styles.legendList}>
        {keys.map((key) => (
          <LegendItem
            key={key}
            samples={[key]}
            name={text.legend.items[key].name}
            text={text.legend.items[key].text}
          />
        ))}
      </ul>
      <p className={styles.note}>{CE_LEGEND}</p>
    </details>
  );
}
