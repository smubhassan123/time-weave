/** Thrown when a caller passes this module a bucket, window, or axis value it cannot use. */
export class CalendarError extends Error {
  override readonly name = 'CalendarError';
}
