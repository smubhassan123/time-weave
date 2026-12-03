import Link from 'next/link';
import type { CSSProperties } from 'react';

import { fillTemplate, plural } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import type { DateWording } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from '../date-label';
import { EntityName } from '../entity-name';
import { Honorific } from '../honorific';

import { xAt } from './drift';
import type { LaneLayout, PlacedMark, WeaveLayout } from './layout';
import styles from './weave-canvas.module.css';
import { WeaveLegend } from './weave-legend';

const text = strings.weave;

/** A life of the weave as its lane header shows it. */
export interface WeaveLifeView {
  readonly id: string;
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: Parameters<typeof Honorific>[0]['forms'] | undefined;
  readonly lifespan: { readonly ah: string; readonly ce: string } | null;
  readonly undated: number;
}

/** CSS custom properties are not in `CSSProperties`; this is the one place that says so. */
const vars = (values: Record<`--${string}`, string | number>): CSSProperties => values;

const px = (value: number) => `${String(Math.round(value * 100) / 100)}px`;

const SHAPE_CLASS = {
  'known-day': styles.knownDay,
  'known-period': styles.knownPeriod,
  between: styles.between,
  after: styles.after,
  before: styles.before,
  span: styles.span,
  'uncertain-span': styles.uncertainSpan,
} as const;

/** Both calendars, or the one text when they say the same thing. */
function Dates({ ah, ce }: { ah: string; ce: string }) {
  return ah === ce ? <span>{ce}</span> : <DateLabel ah={ah} ce={ce} />;
}

function Name({ life }: { life: WeaveLifeView }) {
  return (
    <>
      <EntityName
        transliteration={life.name}
        {...(life.arabic === undefined ? {} : { arabic: life.arabic })}
      />
      {life.honorific === undefined ? null : (
        <>
          {' '}
          <Honorific forms={life.honorific} />
        </>
      )}
    </>
  );
}

const wordings = (items: readonly DateWording[], bare: string, template: string) =>
  items.map((item) => (item.text === null ? bare : fillTemplate(template, { text: item.text })));

/** What a mark says in words for a reader who cannot see it, in both calendars (never by colour alone). */
function MarkWords({
  placed,
  lives,
  life,
}: {
  placed: PlacedMark;
  lives: readonly WeaveLifeView[];
  life: WeaveLifeView;
}) {
  const others = placed.sharedWith
    .filter((index) => index !== placed.laneIndex)
    .map((index) => lives[index]?.name ?? '');
  const sentences = [
    ...(placed.roleLabel === '' ? [] : [fillTemplate(text.words.role, { role: placed.roleLabel })]),
    ...(others.length === 0
      ? []
      : [fillTemplate(text.words.sharedWith, { names: others.join(', ') })]),
    ...wordings(placed.mark.approximate, text.words.approximateBare, text.words.approximate),
    ...wordings(placed.mark.pending, text.words.pendingBare, text.words.pending),
    ...(placed.openTop ? [text.open.earlier] : []),
    ...(placed.openBottom ? [text.open.later] : []),
  ];
  return (
    <span className="visually-hidden">
      <Name life={life} />: {placed.title}. <Dates {...placed.words} />. {sentences.join(' ')}
    </span>
  );
}

function Mark({
  placed,
  lives,
  lane,
  pigment,
  width,
}: {
  placed: PlacedMark;
  lives: readonly WeaveLifeView[];
  lane: LaneLayout;
  pigment: string;
  width: number;
}) {
  const life = lives[placed.laneIndex];
  const { shape } = placed.mark;
  if (life === undefined || !(shape in SHAPE_CLASS)) {
    return null;
  }
  const open = [placed.openTop ? styles.openTop : '', placed.openBottom ? styles.openBottom : ''];
  return (
    <li
      className={[
        styles.mark,
        SHAPE_CLASS[shape as keyof typeof SHAPE_CLASS],
        placed.sharedWith.length > 1 ? styles.shared : '',
        ...open,
        pigment,
      ].join(' ')}
      style={{
        top: px(placed.y0),
        height: px(placed.y1 - placed.y0),
        left: `${String(Math.round((placed.x / width) * 100000) / 1000)}%`,
      }}
      data-lane={lane.index}
    >
      <MarkWords placed={placed} lives={lives} life={life} />
      {placed.hatches.map((hatch) => (
        <span
          key={hatch.y0}
          className={styles.hatch}
          aria-hidden="true"
          style={{ top: px(hatch.y0 - placed.y0), height: px(hatch.y1 - hatch.y0) }}
        />
      ))}
      {shape === 'uncertain-span' && placed.core !== null ? (
        <span
          className={styles.core}
          aria-hidden="true"
          style={{
            top: px(placed.core.y0 - placed.y0),
            height: px(placed.core.y1 - placed.core.y0),
          }}
        />
      ) : null}
      {placed.mark.pending.length > 0 ? (
        <span className={styles.pendingBadge} aria-hidden="true">
          {text.badge.pending}
        </span>
      ) : null}
    </li>
  );
}

function Threads({ layout, pigmentOf }: { layout: WeaveLayout; pigmentOf: (n: number) => string }) {
  const { width, height } = layout;
  return (
    <svg
      className={styles.threads}
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        {layout.lanes.flatMap((lane) => {
          const { thread } = lane;
          if (thread === null) {
            return [];
          }
          const rect = (range: { y0: number; y1: number }) => (
            <rect
              key={range.y0}
              x="0"
              y={range.y0}
              width={width}
              height={Math.max(range.y1 - range.y0, 0)}
            />
          );
          return [
            <clipPath key={`s${String(lane.index)}`} id={`weave-solid-${String(lane.index)}`}>
              {thread.core === null ? null : rect(thread.core)}
            </clipPath>,
            <clipPath key={`d${String(lane.index)}`} id={`weave-dashed-${String(lane.index)}`}>
              {thread.hatches.map(rect)}
            </clipPath>,
          ];
        })}
      </defs>
      {layout.lanes.map((lane) =>
        lane.thread === null ? null : (
          <g key={lane.entityId} className={pigmentOf(lane.pigment)}>
            <path
              d={lane.thread.path}
              className={styles.dashed}
              clipPath={`url(#weave-dashed-${String(lane.index)})`}
            />
            <path
              d={lane.thread.path}
              className={styles.solid}
              clipPath={`url(#weave-solid-${String(lane.index)})`}
            />
          </g>
        ),
      )}
    </svg>
  );
}

/**
 * The weave canvas (W3, M5): one thread per life down a shared calendar, every event as the
 * mark its timing earns, gilt stitches where lives shared a moment, period washes behind the
 * lanes, and a legend for the marks in use. The page is the same on web and mobile; CSS sets
 * the lane width. Dates are in words in the page for every mark, in both calendars, and the
 * reader's display settings choose which shows.
 */
export function WeaveCanvas({
  release,
  layout,
  lives,
}: {
  /** The release the weave is of: a lane's "N undated" chip opens that life's undated events. */
  release: number;
  layout: WeaveLayout;
  lives: readonly WeaveLifeView[];
}) {
  const pigmentOf = (n: number) => styles[`p${String(n)}`] ?? '';
  const { width, height } = layout;
  const percent = (x: number) => `${String(Math.round((x / width) * 100000) / 1000)}%`;
  const placedLabels = layout.labels.flatMap((label) => {
    const placed = layout.marks.find((candidate) => candidate.eventId === label.eventId);
    return placed === undefined ? [] : [{ label, placed }];
  });
  const hasMarks = layout.marks.length > 0 || layout.lanes.some((lane) => lane.thread !== null);

  return (
    <div className={styles.weave}>
      <div className={styles.scroller}>
        <div className={styles.canvas} style={vars({ '--lanes': lives.length })}>
          <ul className={styles.heads} aria-label={text.livesLabel}>
            <li aria-hidden="true" />
            {lives.map((life, index) => (
              <li key={life.id} className={[styles.head, pigmentOf((index % 7) + 1)].join(' ')}>
                <span className={styles.headName}>
                  <span className={styles.swatch} aria-hidden="true" />
                  <span>
                    <Name life={life} />
                  </span>
                </span>
                {life.lifespan === null ? (
                  <span className={styles.headNote}>{text.noDates}</span>
                ) : (
                  <span className={styles.headNote}>
                    <DateLabel {...life.lifespan} />
                  </span>
                )}
                {life.undated === 0 ? null : (
                  <Link
                    href={hrefs.undated(release, life.id)}
                    className={styles.undated}
                    aria-label={plural(life.undated, {
                      one: text.undatedLabel.replace('{count} events', '{count} event'),
                      other: text.undatedLabel,
                    })}
                  >
                    {fillTemplate(text.undated, { count: life.undated })}
                  </Link>
                )}
              </li>
            ))}
          </ul>
          {hasMarks ? (
            <div
              className={styles.plane}
              style={vars({ '--height': px(height) })}
              role="group"
              aria-label={text.canvasLabel}
            >
              <div className={styles.gutter} aria-hidden="true" />
              {layout.ticks.map((tick) => (
                <div
                  key={tick.value}
                  className={styles.tick}
                  style={{ top: px(tick.y), left: 0 }}
                  aria-hidden="true"
                >
                  <span className={styles.tickLabel}>
                    <Dates {...tick.words} />
                  </span>
                </div>
              ))}
              <div className={styles.field}>
                {layout.washes.map((wash, index) => (
                  <div
                    key={wash.eventId}
                    className={[styles.wash, index % 2 === 1 ? styles.washAlt : ''].join(' ')}
                    style={{
                      top: px(wash.y0),
                      height: px(wash.y1 - wash.y0),
                      ...vars({ '--depth': wash.depth }),
                    }}
                  >
                    {wash.hatches.map((hatch) => (
                      <span
                        key={hatch.y0}
                        className={styles.hatch}
                        aria-hidden="true"
                        style={{ top: px(hatch.y0 - wash.y0), height: px(hatch.y1 - hatch.y0) }}
                      />
                    ))}
                    <span className={styles.washName}>{wash.title}</span>
                    <span className="visually-hidden">
                      {wash.title}. <Dates {...wash.words} />.
                      {wash.openTop ? ` ${text.open.earlier}` : ''}
                      {wash.openBottom ? ` ${text.open.later}` : ''}
                    </span>
                  </div>
                ))}
                <Threads layout={layout} pigmentOf={pigmentOf} />
                {layout.lanes.flatMap((lane) =>
                  lane.thread === null
                    ? []
                    : [
                        lane.thread.openTop ? (
                          <span
                            key={`${lane.entityId}-top`}
                            className={[styles.edge, styles.openTop, pigmentOf(lane.pigment)].join(
                              ' ',
                            )}
                            style={{ top: px(14), left: percent(xAt(lane.keys, 14)) }}
                            aria-hidden="true"
                          />
                        ) : null,
                        lane.thread.openBottom ? (
                          <span
                            key={`${lane.entityId}-bottom`}
                            className={[
                              styles.edge,
                              styles.openBottom,
                              pigmentOf(lane.pigment),
                            ].join(' ')}
                            style={{
                              top: px(height - 14),
                              left: percent(xAt(lane.keys, height - 14)),
                            }}
                            aria-hidden="true"
                          />
                        ) : null,
                      ],
                )}
                {layout.stitches.map((stitch) => {
                  const line = stitch.shape === 'known-day';
                  const middle = (stitch.y0 + stitch.y1) / 2;
                  return (
                    <span
                      key={stitch.eventId}
                      className={[styles.stitch, line ? '' : styles.stitchBand].join(' ')}
                      aria-hidden="true"
                      style={{
                        left: percent(stitch.x0),
                        width: percent(stitch.x1 - stitch.x0),
                        top: px(line ? middle - 1 : stitch.y0),
                        height: line ? '2px' : px(stitch.y1 - stitch.y0),
                      }}
                    />
                  );
                })}
                <ul className={styles.marks}>
                  {layout.marks.map((placed) => {
                    const lane = layout.lanes[placed.laneIndex];
                    return lane === undefined ? null : (
                      <Mark
                        key={`${placed.eventId}-${String(placed.laneIndex)}`}
                        placed={placed}
                        lives={lives}
                        lane={lane}
                        pigment={pigmentOf(lane.pigment)}
                        width={width}
                      />
                    );
                  })}
                </ul>
                {placedLabels.map(({ label, placed }) => (
                  <div
                    key={label.eventId}
                    className={[
                      styles.label,
                      pigmentOf(layout.lanes[label.laneIndex]?.pigment ?? 1),
                    ].join(' ')}
                    style={{ top: px(label.y), left: percent(label.x) }}
                    aria-hidden="true"
                  >
                    <span className={styles.labelTitle}>{placed.title}</span>
                    {placed.mark.approximate.map((wording) => (
                      <span
                        key={`${String(wording.endpoint)}${String(wording.text)}`}
                        className={styles.badge}
                      >
                        {wording.text ?? text.badge.approximate}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className={styles.empty}>{text.empty}</p>
          )}
        </div>
      </div>
      <WeaveLegend layout={layout} lives={lives} />
    </div>
  );
}
