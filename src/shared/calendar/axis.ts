import { CalendarError } from './errors';
import { SECONDS_PER_DAY } from './types';
import type { AxisWindow, ValidationResult } from './types';

/** The axis policy (ADR 0003): seconds since 1970-01-01, proleptic Gregorian, 86,400 s a day. */
export const AXIS_POLICY_ID = 'civil-axis-v1';

const DAY_SECONDS = BigInt(SECONDS_PER_DAY);
const TEN = 10n;

/** An exact decimal: `n / 10^scale`. Private to this module; callers pass strings. */
interface Scaled {
  readonly n: bigint;
  readonly scale: number;
}

/** ADR 0003 canonical form (the ADR also rules out `-0`). */
const CANONICAL = /^-?(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$/;

function isCanonical(text: string): boolean {
  return CANONICAL.test(text) && text !== '-0';
}

function scaled(text: string): Scaled {
  if (!isCanonical(text)) {
    throw new CalendarError(`Not a canonical axis value: ${JSON.stringify(text)}`);
  }
  const dot = text.indexOf('.');
  if (dot === -1) {
    return { n: BigInt(text), scale: 0 };
  }
  return { n: BigInt(text.slice(0, dot) + text.slice(dot + 1)), scale: text.length - dot - 1 };
}

/** Negative, zero, or positive as `a` is before, equal to, or after `b`. */
export function compareAxisValues(a: string, b: string): number {
  const left = scaled(a);
  const right = scaled(b);
  const scale = Math.max(left.scale, right.scale);
  const x = left.n * TEN ** BigInt(scale - left.scale);
  const y = right.n * TEN ** BigInt(scale - right.scale);
  if (x === y) {
    return 0;
  }
  return x < y ? -1 : 1;
}

function toDayNumber(days: bigint): number {
  const day = Number(days);
  if (!Number.isSafeInteger(day)) {
    throw new CalendarError('Axis value is too far from the epoch to place on a calendar');
  }
  return day;
}

function dayUnit(value: Scaled): bigint {
  return DAY_SECONDS * TEN ** BigInt(value.scale);
}

/** The axis day that contains the value: the greatest day number whose start is <= the value. */
export function floorDay(text: string): number {
  const value = scaled(text);
  const unit = dayUnit(value);
  const quotient = value.n / unit;
  return toDayNumber(value.n < 0n && value.n % unit !== 0n ? quotient - 1n : quotient);
}

/** The first axis day whose start is >= the value. */
export function ceilDay(text: string): number {
  const value = scaled(text);
  const unit = dayUnit(value);
  const quotient = value.n / unit;
  return toDayNumber(value.n > 0n && value.n % unit !== 0n ? quotient + 1n : quotient);
}

/** Whether the value is exactly midnight at the start of an axis day. */
export function isDayStart(text: string): boolean {
  const value = scaled(text);
  return value.n % dayUnit(value) === 0n;
}

/** The axis value (canonical decimal string) of midnight at the start of a day number. */
export function dayToAxisValue(day: number): string {
  return (BigInt(day) * DAY_SECONDS).toString();
}

/** Midnight at the start of the axis day that holds the value, as an axis value. */
export function startOfDay(text: string): string {
  return dayToAxisValue(floorDay(text));
}

/** `[startDay, endDay)` as a window: the shape of every calendar bucket. */
export function dayRangeWindow(startDay: number, endDay: number): AxisWindow {
  return {
    lower: dayToAxisValue(startDay),
    lowerInclusive: true,
    upper: dayToAxisValue(endDay),
    upperInclusive: false,
  };
}

/** A singleton `[t, t]`: an exact instant. Throws `CalendarError` unless `t` is canonical. */
export function exactInstant(axisValue: string): AxisWindow {
  scaled(axisValue);
  return { lower: axisValue, lowerInclusive: true, upper: axisValue, upperInclusive: true };
}

/** Checks the ADR 0003 rules for a bound object. */
export function validateWindow(window: AxisWindow): ValidationResult {
  const { lower, upper } = window;
  if (lower !== null && !isCanonical(lower)) {
    return { ok: false, reason: 'The lower bound is not a canonical decimal string' };
  }
  if (upper !== null && !isCanonical(upper)) {
    return { ok: false, reason: 'The upper bound is not a canonical decimal string' };
  }
  if (lower === null && window.lowerInclusive) {
    return { ok: false, reason: 'An unbounded lower side cannot be inclusive' };
  }
  if (upper === null && window.upperInclusive) {
    return { ok: false, reason: 'An unbounded upper side cannot be inclusive' };
  }
  if (lower === null || upper === null) {
    return { ok: true };
  }
  const order = compareAxisValues(lower, upper);
  if (order > 0) {
    return { ok: false, reason: 'The lower bound is after the upper bound' };
  }
  if (order === 0 && !(window.lowerInclusive && window.upperInclusive)) {
    return { ok: false, reason: 'A window with equal bounds must include both' };
  }
  return { ok: true };
}
