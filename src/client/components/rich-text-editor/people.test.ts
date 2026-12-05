import { describe, expect, it } from 'vitest';

import { createMentionIndex, matchMentions } from '@/shared/editor';
import type { EventListItem, SimilarEntityCandidate } from '@/shared/model';

import { eventLine, personLine, personTargetOf, threadColor } from './people';

function person(
  id: string,
  displayName: string,
  patch: Partial<SimilarEntityCandidate> = {},
): SimilarEntityCandidate {
  return {
    id,
    entityType: 'person',
    readiness: 'ready',
    displayName,
    aliases: [],
    names: { version: 1, english: displayName },
    summary: null,
    honorificKey: null,
    imageryPolicy: 'default',
    ...patch,
  };
}

const ABU_BAKR = person('00000000-0000-4000-8000-000000000001', 'Abu Bakr', {
  names: { version: 1, english: 'Abu Bakr', kunya: 'Abū Bakr', laqab: 'al-Ṣiddīq' },
  summary: 'The first caliph.',
});
const SUFYAN_ELDER = person('00000000-0000-4000-8000-000000000002', 'Abū Sufyān', {
  names: { version: 1, english: 'Abū Sufyān', kunya: 'Abū Sufyān' },
  summary: 'Led the Quraysh at Uḥud and the Trench.',
});
const SUFYAN_OTHER = person('00000000-0000-4000-8000-000000000003', 'Abū Sufyān', {
  names: { version: 1, english: 'Abū Sufyān', kunya: 'Abū Sufyān' },
  summary: 'A companion who reported the Prophet’s letter to Heraclius.',
});
const QURAYSH = person('00000000-0000-4000-8000-000000000004', 'Quraysh', {
  entityType: 'group',
  readiness: 'draft',
});

const index = createMentionIndex(
  [ABU_BAKR, SUFYAN_ELDER, SUFYAN_OTHER, QURAYSH].map(personTargetOf),
);

describe('the people picker', () => {
  it('finds Abu Bakr by "siddiq", through his epithet', () => {
    expect(matchMentions(index, 'siddiq').map(({ entity }) => entity.id)).toEqual([ABU_BAKR.id]);
  });

  it('finds Abu Bakr by "abu bakr", "Abū Bakr" and "bakr"', () => {
    for (const typed of ['abu bakr', 'Abū Bakr', 'bakr']) {
      expect(matchMentions(index, typed).map(({ entity }) => entity.id)).toContain(ABU_BAKR.id);
    }
  });

  it('offers both people called Abū Sufyān, each with a line that tells it from the other', () => {
    const found = matchMentions(index, 'abu sufyan');
    expect(found.map(({ entity }) => entity.id)).toEqual([SUFYAN_ELDER.id, SUFYAN_OTHER.id]);
    const lines = found.map(({ entity }) => personLine(entity));
    expect(new Set(lines).size).toBe(2);
    expect(lines[0]).toContain('Uḥud');
    expect(lines[1]).toContain('Heraclius');
  });

  it('says what kind each is, and that a draft is a draft', () => {
    expect(personLine(ABU_BAKR)).toBe('Person · The first caliph.');
    expect(personLine(QURAYSH)).toBe('Group · draft');
  });

  it('falls back to a name part when there is no summary, and shortens a long line', () => {
    expect(
      personLine(
        person('00000000-0000-4000-8000-000000000005', 'X', {
          names: { version: 1, english: 'X', laqab: 'al-Fārūq' },
        }),
      ),
    ).toBe('Person · al-Fārūq');
    const long = personLine(
      person('00000000-0000-4000-8000-000000000006', 'Y', {
        summary: 'a'.repeat(200),
      }),
    );
    expect(long.length).toBeLessThan(90);
    expect(long.endsWith('…')).toBe(true);
  });
});

describe('thread colors', () => {
  it('give the same person the same color every time, one of the seven threads', () => {
    expect(threadColor(ABU_BAKR.id)).toBe(threadColor(ABU_BAKR.id));
    expect(threadColor(ABU_BAKR.id)).toMatch(/^var\(--thread-[1-7]\)$/u);
  });
});

describe('event lines', () => {
  const event: EventListItem = {
    id: '00000000-0000-4000-8000-0000000000d1',
    title: 'Battle of Badr',
    titleAr: null,
    kind: 'momentary',
    displayClass: 'event',
    readiness: 'draft',
    lifespanOf: null,
    participantIds: [],
  };

  it('says it is an event, what kind, whether it is a draft, and that choosing links it', () => {
    expect(eventLine(event)).toBe('Event · A moment · draft · links instead of mentions');
  });

  it('names the person whose life it is', () => {
    expect(
      eventLine({
        ...event,
        readiness: 'ready',
        lifespanOf: { entityType: 'person', name: 'ʿAlī' },
      }),
    ).toBe('Event · ʿAlī · links instead of mentions');
  });
});
