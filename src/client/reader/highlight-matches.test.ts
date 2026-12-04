// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { matchRanges } from './highlight-matches';

function page(html: string): HTMLElement {
  const root = document.createElement('main');
  root.innerHTML = html;
  return root;
}

describe('the matches of a search in the article', () => {
  it('"Ali" highlights "ʿAlī" and leaves the text as it was', () => {
    const root = page('<p>Then <a>ʿAlī</a> rode out, and Khalid followed ʿAli ibn Abī Ṭālib.</p>');
    const before = root.innerHTML;
    expect(matchRanges(root, 'Ali').map((range) => range.toString())).toEqual(['ʿAlī', 'ʿAli']);
    expect(root.innerHTML).toBe(before);
  });

  it('finds a word in every text node, in order, whatever the markup around it', () => {
    const root = page('<h2>al-Ṣiddīq</h2><p>He was called <em>al-Siddiq</em>.</p>');
    expect(matchRanges(root, 'siddiq').map((range) => range.toString())).toEqual([
      'Ṣiddīq',
      'Siddiq',
    ]);
  });

  it('finds nothing for words that are not there, or no words', () => {
    const root = page('<p>Abu Bakr</p>');
    expect(matchRanges(root, 'umar')).toEqual([]);
    expect(matchRanges(root, '  ')).toEqual([]);
  });
});
