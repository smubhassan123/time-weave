import { findMatches } from '@/shared/editor';

/**
 * The matches of a search text inside a page (plan 10.10), as ranges over the page's own text
 * nodes. Nothing in the page changes: the browser draws the ranges (the CSS Custom Highlight
 * API), so the article reads exactly as it did. The words are matched as the index matched
 * them, so "Ali" is found in "ʿAlī".
 */
export function matchRanges(root: Node, text: string): Range[] {
  const ranges: Range[] = [];
  const nodes = root.ownerDocument?.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (
    let node = nodes?.nextNode();
    node !== null && node !== undefined;
    node = nodes?.nextNode()
  ) {
    for (const { start, end } of findMatches(node.textContent ?? '', text)) {
      const range = new Range();
      range.setStart(node, start);
      range.setEnd(node, end);
      ranges.push(range);
    }
  }
  return ranges;
}
