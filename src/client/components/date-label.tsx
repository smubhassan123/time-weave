import type { DateWords } from '@/shared/calendar';

/**
 * A date in both calendars. The strings arrive already formatted (formatting lives in
 * src/shared/calendar); CSS on `data-dates` chooses which to show and in what order. Where there
 * are no Hijri words (`ah` is `null`: a date before 1 AH, or a range across it) the CE words
 * stand alone, whatever the reader chose, so a date is never printed twice.
 */
export function DateLabel({ ah, ce }: DateWords) {
  if (ah === null) {
    return <span className="date">{ce}</span>;
  }
  return (
    <span className="date">
      <span className="date-ah">{ah}</span>
      <span className="date-ce">{ce}</span>
    </span>
  );
}
