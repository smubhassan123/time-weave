import { EntityName } from './entity-name';
import { Honorific } from './honorific';

/** A life's name in both scripts, with its honorific when it has one (a row, a card, a chip). */
export function LifeName({
  name,
  arabic,
  honorific,
}: {
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: Parameters<typeof Honorific>[0]['forms'] | undefined;
}) {
  return (
    <>
      <EntityName transliteration={name} {...(arabic === undefined ? {} : { arabic })} />
      {honorific === undefined ? null : (
        <>
          {' '}
          <Honorific forms={honorific} />
        </>
      )}
    </>
  );
}
