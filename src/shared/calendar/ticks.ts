import { ceilDay, compareAxisValues, dayToAxisValue, floorDay } from './axis';
import { nextBucket, startDay } from './bucket';
import { ceBucketOf, ceDateOf, ceStartDay } from './ce-display';
import { CalendarError } from './errors';
import { formatBucket } from './format-bucket';
import { dayToHijri, hijriLabel, hijriToDay } from './hijri';
import type { Bucket, MonthBucket, Precision, YearBucket } from './types';

export interface AxisTick {
  /** Axis value (canonical decimal string) of the first instant of the tick's bucket. */
  readonly value: string;
  readonly label: string;
}

interface Step {
  readonly unit: Precision;
  readonly every: number;
}

/**
 * Coarsest to finest. Year steps count display years ("500 BCE", "1500 CE"); month steps
 * count from January; day steps count from the 1st of the month.
 */
const STEPS: readonly Step[] = [
  ...[1000, 500, 250, 100, 50, 25, 10, 5, 2, 1].map((every): Step => ({ unit: 'year', every })),
  ...[6, 3, 1].map((every): Step => ({ unit: 'month', every })),
  ...[10, 5, 2, 1].map((every): Step => ({ unit: 'day', every })),
];

/** The year as people count it: 1 CE is 1, 1 BCE (astronomical 0) is also 1. */
function displayYear(year: number): number {
  return year >= 1 ? year : 1 - year;
}

/** Collects ticks, giving up with `null` as soon as there are more than `limit`. */
function collect(
  limit: number,
  visit: (add: (bucket: Bucket) => boolean) => void,
  tick: (bucket: Bucket) => AxisTick = (bucket) => ({
    value: dayToAxisValue(ceStartDay(bucket)),
    label: formatBucket(bucket),
  }),
): AxisTick[] | null {
  const ticks: AxisTick[] = [];
  visit((bucket) => {
    ticks.push(tick(bucket));
    return ticks.length <= limit;
  });
  return ticks.length > limit ? null : ticks;
}

function yearTicks(every: number, first: number, last: number, limit: number): AxisTick[] | null {
  return collect(limit, (add) => {
    let bucket: YearBucket = { precision: 'year', year: ceDateOf(first).year };
    while (ceStartDay(bucket) <= last) {
      const matches = displayYear(bucket.year) % every === 0;
      if (matches && ceStartDay(bucket) >= first && !add(bucket)) {
        return;
      }
      bucket = nextBucket(bucket);
    }
  });
}

function monthTicks(every: number, first: number, last: number, limit: number): AxisTick[] | null {
  return collect(limit, (add) => {
    const { year, month } = ceDateOf(first);
    let bucket: MonthBucket = { precision: 'month', year, month };
    while (ceStartDay(bucket) <= last) {
      const matches = (bucket.month - 1) % every === 0;
      if (matches && ceStartDay(bucket) >= first && !add(bucket)) {
        return;
      }
      bucket = nextBucket(bucket);
    }
  });
}

function dayTicks(every: number, first: number, last: number, limit: number): AxisTick[] | null {
  return collect(limit, (add) => {
    for (let day = first; day <= last; day += 1) {
      const bucket = ceBucketOf(day, 'day');
      if (bucket.precision === 'day' && (bucket.day - 1) % every === 0 && !add(bucket)) {
        return;
      }
    }
  });
}

function ticksFor(step: Step, first: number, last: number, limit: number): AxisTick[] | null {
  if (step.unit === 'year') {
    return yearTicks(step.every, first, last, limit);
  }
  if (step.unit === 'month') {
    return monthTicks(step.every, first, last, limit);
  }
  return dayTicks(step.every, first, last, limit);
}

/**
 * Tick marks for an axis range, for any zoom level. Picks the finest step (from millennia
 * down to single days) that gives at most `maxTicks` ticks and places each tick on the first
 * instant of a CE-convention bucket inside `[startAxis, endAxis]`. Labels are at the step's
 * precision. Returns no ticks when even the coarsest step has too many, or the range holds
 * no bucket start. This is display support only: no tick is ever a date claim.
 */
export function axisTicks(startAxis: string, endAxis: string, maxTicks: number): AxisTick[] {
  if (!Number.isInteger(maxTicks) || maxTicks < 1) {
    return [];
  }
  if (compareAxisValues(startAxis, endAxis) > 0) {
    throw new CalendarError('The axis range starts after it ends');
  }
  const first = ceilDay(startAxis);
  const last = floorDay(endAxis);
  let best: AxisTick[] = [];
  for (const step of STEPS) {
    const ticks = ticksFor(step, first, last, maxTicks);
    if (ticks === null) {
      break;
    }
    if (ticks.length > 0) {
      best = ticks;
    }
  }
  return best;
}

/** Coarsest to finest: whole Hijri years by 100 down to 1, then the 12 months of each year. */
const HIJRI_STEPS: readonly Step[] = [
  ...[100, 50, 25, 10, 5, 2, 1].map((every): Step => ({ unit: 'year', every })),
  { unit: 'month', every: 1 },
];

const hijriStart = (bucket: Bucket): number => startDay(bucket, hijriToDay);

const hijriTick = (bucket: Bucket): AxisTick => ({
  value: dayToAxisValue(hijriStart(bucket)),
  label: hijriLabel(bucket),
});

function hijriTicksFor(step: Step, first: number, last: number, limit: number): AxisTick[] | null {
  return collect(
    limit,
    (add) => {
      const { year, month } = dayToHijri(first);
      let bucket: YearBucket | MonthBucket =
        step.unit === 'year' ? { precision: 'year', year } : { precision: 'month', year, month };
      while (hijriStart(bucket) <= last) {
        const matches = bucket.precision !== 'year' || bucket.year % step.every === 0;
        if (matches && hijriStart(bucket) >= first && !add(bucket)) {
          return;
        }
        bucket = nextBucket(bucket);
      }
    },
    hijriTick,
  );
}

/**
 * Tick marks in Hijri years and months, chosen like `axisTicks`: the finest step with at most
 * `maxTicks` ticks, each on the first day of an arithmetic Hijri bucket ("Rabīʿ I 1 AH"). There
 * are none before 1 Muḥarram 1 AH. Display support only: a tick never claims a date, and it
 * does not carry the sighting tolerance of a Hijri date.
 */
export function hijriTicks(startAxis: string, endAxis: string, maxTicks: number): AxisTick[] {
  if (!Number.isInteger(maxTicks) || maxTicks < 1) {
    return [];
  }
  if (compareAxisValues(startAxis, endAxis) > 0) {
    throw new CalendarError('The axis range starts after it ends');
  }
  const first = Math.max(ceilDay(startAxis), hijriToDay(1, 1, 1));
  const last = floorDay(endAxis);
  if (first > last) {
    return [];
  }
  let best: AxisTick[] = [];
  for (const step of HIJRI_STEPS) {
    const ticks = hijriTicksFor(step, first, last, maxTicks);
    if (ticks === null) {
      break;
    }
    if (ticks.length > 0) {
      best = ticks;
    }
  }
  return best;
}
