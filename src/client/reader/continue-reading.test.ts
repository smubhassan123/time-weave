import { describe, expect, it } from 'vitest';

import type { ContinueIndex, ReaderProgress } from '@/shared/model';

import { resolveContinue } from './continue-reading';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ALI = uuid(1);
const KHADIJAH = uuid(2);
const PATH = uuid(50);
const BADR = uuid(11);

const progress = (
  scope: 'life' | 'path',
  id: string,
  extra: Partial<ReaderProgress> = {},
): ReaderProgress => ({
  scope,
  id,
  target: BADR,
  position: 3,
  release: 1,
  title: 'The Battle of Badr',
  ...extra,
});

const index: ContinueIndex = {
  lives: {
    [ALI]: { name: 'ʿAlī', arabic: 'علي', total: 38 },
    [KHADIJAH]: {
      name: 'Khadījah',
      honorific: { ligature: 'x', english: 'y', abbreviation: 'z' },
      total: 14,
    },
  },
  paths: { [PATH]: { title: 'From Mecca to Medina', total: 11 } },
};

describe('resolveContinue', () => {
  it('hides when there is no progress', () => {
    expect(resolveContinue([], index, 4)).toBeNull();
  });

  it('links a life to its saved event in the current release', () => {
    expect(resolveContinue([progress('life', ALI)], index, 4)).toEqual({
      scope: 'life',
      id: ALI,
      name: 'ʿAlī',
      arabic: 'علي',
      honorific: undefined,
      title: 'The Battle of Badr',
      position: 3,
      total: 38,
      href: `/r/4/v2/lives/${ALI}/read/${BADR}`,
    });
  });

  it('links a path to its saved step', () => {
    const step = uuid(51);
    expect(resolveContinue([progress('path', PATH, { target: step })], index, 4)).toMatchObject({
      scope: 'path',
      name: 'From Mecca to Medina',
      total: 11,
      href: `/r/4/paths/${PATH}/read/${step}`,
    });
  });

  it('finds the same life by id after a new release, with the name and total of that release', () => {
    const saved = progress('life', ALI, { release: 1 });
    const renamed: ContinueIndex = {
      ...index,
      lives: { [ALI]: { name: 'Alī ibn Abī Ṭālib', total: 40 } },
    };
    expect(resolveContinue([saved], index, 1)?.href).toBe(`/r/1/v2/lives/${ALI}/read/${BADR}`);
    expect(resolveContinue([saved], renamed, 2)).toMatchObject({
      name: 'Alī ibn Abī Ṭālib',
      total: 40,
      href: `/r/2/v2/lives/${ALI}/read/${BADR}`,
    });
  });

  it('takes the most recent place and skips one whose life or path is gone', () => {
    const gone = uuid(99);
    const places = [
      progress('life', gone),
      progress('path', uuid(98)),
      progress('life', KHADIJAH, { position: 5 }),
      progress('life', ALI),
    ];
    expect(resolveContinue(places, index, 4)).toMatchObject({ id: KHADIJAH, position: 5 });
    expect(resolveContinue([progress('life', gone)], index, 4)).toBeNull();
  });

  it('does not read a path id as a life, or the reverse', () => {
    expect(resolveContinue([progress('life', PATH)], index, 4)).toBeNull();
    expect(resolveContinue([progress('path', ALI)], index, 4)).toBeNull();
  });

  it('never shows a position past the end of a life that got shorter', () => {
    expect(resolveContinue([progress('life', ALI, { position: 60 })], index, 4)).toMatchObject({
      position: 38,
      total: 38,
    });
  });
});
