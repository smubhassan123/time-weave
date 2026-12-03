import { describe, expect, it } from 'vitest';

import { createMentionIndex, findPossibleMentions, matchMentions } from './mention-match';
import type { MentionTarget } from './mention-match';

const people: MentionTarget[] = [
  {
    id: 'abu-bakr',
    forms: ['Abu Bakr', 'ʿAbd Allāh ibn Abī Quḥāfa', 'Abū Bakr', 'al-Ṣiddīq', 'أبو بكر'],
  },
  { id: 'ali', forms: ['ʿAlī', 'ʿAlī ibn Abī Ṭālib', 'علي'] },
  { id: 'sufyan-harb', forms: ['Abū Sufyān ibn Ḥarb', 'Abū Sufyān', 'أبو سفيان'] },
  { id: 'sufyan-harith', forms: ['Abū Sufyān ibn al-Ḥārith', 'Abū Sufyān'] },
  { id: 'quraysh', forms: ['Quraysh', 'قريش'] },
  { id: 'qurayzah', forms: ['Banū Qurayẓah'] },
];
const index = createMentionIndex(people);
const ids = (query: string) => matchMentions(index, query).map((target) => target.id);

describe('matching a typed name against the people', () => {
  it('finds Abu Bakr by "siddiq", with no diacritics and no "al-"', () => {
    expect(ids('siddiq')).toEqual(['abu-bakr']);
    expect(ids('Ṣiddīq')).toEqual(['abu-bakr']);
    expect(ids('al-siddiq')).toEqual(['abu-bakr']);
  });

  it('matches every name form in any script, ignoring ʿ ʾ and diacritics', () => {
    expect(ids('ali')).toEqual(['ali']);
    expect(ids('ʿAlī')).toEqual(['ali']);
    expect(ids('أبو بكر')).toEqual(['abu-bakr']);
    expect(ids('quhafa')).toEqual(['abu-bakr']);
  });

  it('finds a name from the start of any of its words, and ranks the start of a name first', () => {
    expect(ids('qur')).toEqual(['quraysh', 'qurayzah']);
    expect(ids('abu')).toEqual(['abu-bakr', 'sufyan-harb', 'sufyan-harith']);
    expect(ids('quraysh')).toEqual(['quraysh']);
  });

  it('finds nobody for a name nobody has, and everybody (up to the limit) for an empty query', () => {
    expect(ids('zubayr')).toEqual([]);
    expect(matchMentions(index, '', 3)).toHaveLength(3);
  });

  it('offers both Abū Sufyāns, which the picker tells apart by their other fields', () => {
    const found = matchMentions(index, 'abu sufyan');
    expect(found.map((target) => target.id)).toEqual(['sufyan-harb', 'sufyan-harith']);
    expect(matchMentions(index, 'abu sufyan ibn harb').map((target) => target.id)).toEqual([
      'sufyan-harb',
    ]);
    expect(matchMentions(index, 'abu sufyan ibn al-harith').map((target) => target.id)).toEqual([
      'sufyan-harith',
    ]);
  });
});

describe('finding plain text that is a known name', () => {
  const find = (text: string) => findPossibleMentions(index, text);

  it('marks the exact name, with its offsets, even with other spelling or marks', () => {
    const text = 'Then ʿAlī and Quraysh met.';
    expect(find(text)).toEqual([
      { from: 5, to: 9, id: 'ali' },
      { from: 14, to: 21, id: 'quraysh' },
    ]);
    expect(find('then ali spoke')).toEqual([{ from: 5, to: 8, id: 'ali' }]);
  });

  it('prefers the longest name that starts at a word', () => {
    expect(find('He met Abū Sufyān ibn Ḥarb today')).toEqual([
      { from: 7, to: 26, id: 'sufyan-harb' },
    ]);
    expect(find('Banū Qurayẓah')).toEqual([{ from: 0, to: 13, id: 'qurayzah' }]);
  });

  it('leaves out a name two people have: the author chooses in the picker', () => {
    expect(find('Abū Sufyān came.')).toEqual([]);
  });

  it('marks nothing in text with no name, a word that only starts a name, or a name too short', () => {
    expect(find('The cold wind blew.')).toEqual([]);
    expect(find('Qur')).toEqual([]);
    expect(createMentionIndex([{ id: 'x', forms: ['Al'] }]).entries).toHaveLength(1);
    expect(findPossibleMentions(createMentionIndex([{ id: 'x', forms: ['Al'] }]), 'Al')).toEqual(
      [],
    );
  });

  it('finds a name next to punctuation', () => {
    expect(find('(ʿAlī), Quraysh.')).toEqual([
      { from: 1, to: 5, id: 'ali' },
      { from: 8, to: 15, id: 'quraysh' },
    ]);
  });
});
