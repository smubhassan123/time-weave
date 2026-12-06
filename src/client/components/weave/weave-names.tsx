import type { DateWords } from '@/shared/calendar';

import { EntityName } from '../entity-name';
import { Honorific } from '../honorific';

/** A life of the weave as its lane header shows it. */
export interface WeaveLifeView {
  readonly id: string;
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: Parameters<typeof Honorific>[0]['forms'] | undefined;
  readonly lifespan: DateWords | null;
  readonly undated: number;
  /** Where reading this life on its own is (the name is a link to it). */
  readonly readHref: string;
  /** The weave without this life, or `null` when it is the only one. */
  readonly removeHref: string | null;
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
