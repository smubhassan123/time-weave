import { describe, expect, it } from 'vitest';

import { LIVES_PER_PAGE, visibleLives } from './life-filter';

const life = (name: string, arabic?: string, aliases: string[] = []) => ({
  name,
  arabic,
  aliases,
});

const lives = [
  life('Abū Bakr al-Ṣiddīq', 'أبو بكر الصديق', ['Abdullah ibn Abi Quhafa']),
  life('ʿAlī ibn Abī Ṭālib', 'علي بن أبي طالب'),
  life('Khālid ibn al-Walīd', 'خالد بن الوليد', ['Sayf Allah']),
  life('ʿUthmān ibn ʿAffān', 'عثمان بن عفان'),
];
const namesOf = (query: string, revealed = LIVES_PER_PAGE) =>
  visibleLives(lives, query, revealed).shown.map((match) => match.name);

describe('filtering the lives', () => {
  it('finds a life by its name without accents, marks, or case', () => {
    expect(namesOf('siddiq')).toEqual(['Abū Bakr al-Ṣiddīq']);
    expect(namesOf('ALI')).toEqual(['ʿAlī ibn Abī Ṭālib']);
    expect(namesOf('uthman')).toEqual(['ʿUthmān ibn ʿAffān']);
    expect(namesOf('ʿali')).toEqual(['ʿAlī ibn Abī Ṭālib']);
  });

  it('finds a life by its Arabic name, with or without harakat', () => {
    expect(namesOf('الصديق')).toEqual(['Abū Bakr al-Ṣiddīq']);
    expect(namesOf('عُثْمَان')).toEqual(['ʿUthmān ibn ʿAffān']);
    expect(namesOf('ابو بكر')).toEqual(['Abū Bakr al-Ṣiddīq']);
  });

  it('finds a life by its aliases', () => {
    expect(namesOf('sayf')).toEqual(['Khālid ibn al-Walīd']);
    expect(namesOf('quhafa')).toEqual(['Abū Bakr al-Ṣiddīq']);
  });

  it('needs every word of the query to start a word of the names, and not match mid-word', () => {
    expect(namesOf('ibn walid')).toEqual(['Khālid ibn al-Walīd']);
    expect(namesOf('ibn')).toHaveLength(4);
    expect(namesOf('iddiq')).toEqual([]);
    expect(namesOf('xyz')).toEqual([]);
  });

  it('matches a hyphenated form as typed', () => {
    expect(namesOf('al-siddiq')).toEqual(['Abū Bakr al-Ṣiddīq']);
  });

  it('shows every life when the query is blank or only punctuation', () => {
    expect(namesOf('')).toHaveLength(4);
    expect(namesOf('   ')).toHaveLength(4);
  });
});

describe('revealing more lives', () => {
  const many = Array.from({ length: 150 }, (_, index) => life(`Person ${String(index)}`));

  it('shows the first 60 and adds 60 each time more are revealed', () => {
    expect(LIVES_PER_PAGE).toBe(60);
    const first = visibleLives(many, '', LIVES_PER_PAGE);
    expect(first.shown).toHaveLength(60);
    expect(first.total).toBe(150);
    expect(visibleLives(many, '', 2 * LIVES_PER_PAGE).shown).toHaveLength(120);
    expect(visibleLives(many, '', 3 * LIVES_PER_PAGE).shown).toHaveLength(150);
  });

  it('shows every match while filtering, however few are revealed', () => {
    const matches = visibleLives(many, 'person', LIVES_PER_PAGE);
    expect(matches.shown).toHaveLength(150);
    expect(matches.total).toBe(150);
  });
});
