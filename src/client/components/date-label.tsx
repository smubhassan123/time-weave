/**
 * A date in both calendars. The strings arrive already formatted (formatting lives in
 * src/shared/calendar); CSS on `data-dates` chooses which to show and in what order.
 */
export function DateLabel({ ah, ce }: { ah: string; ce: string }) {
  return (
    <span className="date">
      <span className="date-ah">{ah}</span>
      <span className="date-ce">{ce}</span>
    </span>
  );
}
