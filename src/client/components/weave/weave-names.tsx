import { DateLabel } from '../date-label';
import { EntityName } from '../entity-name';
import { Honorific } from '../honorific';

/** A life of the weave as its lane header shows it. */
export interface WeaveLifeView {
  readonly id: string;
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: Parameters<typeof Honorific>[0]['forms'] | undefined;
  readonly lifespan: { readonly ah: string; readonly ce: string } | null;
  readonly undated: number;
  /** Where reading this life on its own is (the name is a link to it). */
  readonly readHref: string;
  /** The weave without this life, or `null` when it is the only one. */
  readonly removeHref: string | null;
}

/** Both calendars, or the one text when they say the same thing. */
export function Dates({ ah, ce }: { ah: string; ce: string }) {
  return ah === ce ? <span>{ce}</span> : <DateLabel ah={ah} ce={ce} />;
}

/** A life's name in both scripts, with its honorific. */
export function Name({ life }: { life: Pick<WeaveLifeView, 'name' | 'arabic' | 'honorific'> }) {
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
