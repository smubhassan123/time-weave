import { honorificKeySchema, honorifics } from '@/shared/conventions';
import { initialOf } from '@/shared/helpers';
import type { ParticipantEntity } from '@/shared/model';

import { ArabicText } from './arabic-text';
import { EntityName } from './entity-name';
import { Honorific } from './honorific';

/** The first letter of the name, in the script a glyph shows: the Arabic one when there is one. */
export function glyphOf(entity: ParticipantEntity) {
  return entity.arabic === null ? (
    initialOf(entity.name)
  ) : (
    <ArabicText>{initialOf(entity.arabic)}</ArabicText>
  );
}

/** A participant's name in both scripts, with the honorific of the entity when it has one. */
export function PersonName({ entity }: { entity: ParticipantEntity }) {
  const key = honorificKeySchema.safeParse(entity.honorificKey);
  return (
    <>
      <EntityName
        transliteration={entity.name}
        {...(entity.arabic === null ? {} : { arabic: entity.arabic })}
      />
      {key.success ? (
        <>
          {' '}
          <Honorific forms={honorifics[key.data].forms} />
        </>
      ) : null}
    </>
  );
}
