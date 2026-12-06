import { describe, expect, it } from 'vitest';

import { RICH_TEXT_SCHEMA_VERSION } from '@/shared/model';
import type { AccountField } from '@/shared/model';

import { splitAccount } from './split-account';
import {
  ABU_BAKR,
  ALI,
  BADR,
  doc,
  eventRef,
  honorific,
  mention,
  paragraph,
  text,
} from './testing/rich-text-docs';

const field = (...content: Record<string, unknown>[]): AccountField =>
  ({ schemaVersion: RICH_TEXT_SCHEMA_VERSION, doc: doc(...content) }) as AccountField;

const contentOf = (value: AccountField | null) => value?.doc.content;

// Positions: 0 opens the paragraph, so its first inline is at 1. The mention and the honorific
// are one each, the text after them is 30 characters, and "Badr" is the next four.
const ACCOUNT = field(
  paragraph(
    mention(ABU_BAKR),
    honorific('radi'),
    text(' stayed beside the Prophet at '),
    text('Badr', [{ type: 'bold' }, eventRef(BADR)]),
    text(' while '),
    mention(ALI),
    text(' held the line.'),
  ),
);
const BADR_FROM = 33;
const BADR_TO = 37;

describe('splitting an account for a sub-event', () => {
  it('moves all of it when no part is chosen, and leaves nothing', () => {
    const split = splitAccount(ACCOUNT, null);
    expect(split).toEqual({ ok: true, moved: ACCOUNT, kept: null });
  });

  it('treats a selection of the whole text like no selection', () => {
    expect(splitAccount(ACCOUNT, { from: 0, to: 1000 })).toEqual({
      ok: true,
      moved: ACCOUNT,
      kept: null,
    });
  });

  it('moves a selected part with its marks and event link unchanged, and keeps the rest', () => {
    const split = splitAccount(ACCOUNT, { from: BADR_FROM, to: BADR_TO });
    if (!split.ok) {
      throw new Error('expected a split');
    }
    expect(contentOf(split.moved)).toEqual([
      paragraph(text('Badr', [{ type: 'bold' }, eventRef(BADR)])),
    ]);
    expect(contentOf(split.kept)).toEqual([
      paragraph(
        mention(ABU_BAKR),
        honorific('radi'),
        text(' stayed beside the Prophet at  while '),
        mention(ALI),
        text(' held the line.'),
      ),
    ]);
  });

  it('moves mentions and honorifics with their attributes, as the same nodes', () => {
    // From the first mention to the end of " stayed" (1 + 1 + 1 + 7).
    const split = splitAccount(ACCOUNT, { from: 1, to: 10 });
    if (!split.ok) {
      throw new Error('expected a split');
    }
    expect(contentOf(split.moved)).toEqual([
      paragraph(mention(ABU_BAKR), honorific('radi'), text(' stayed')),
    ]);
    expect(contentOf(split.kept)?.[0]).toEqual(
      paragraph(
        text(' beside the Prophet at '),
        text('Badr', [{ type: 'bold' }, eventRef(BADR)]),
        text(' while '),
        mention(ALI),
        text(' held the line.'),
      ),
    );
  });

  it('joins what is left around a selection that crosses paragraphs', () => {
    const two = field(paragraph(text('First part.')), paragraph(text('Second part.')));
    // From inside the first ("First |part.") to inside the second ("Second| part.").
    const split = splitAccount(two, { from: 7, to: 20 });
    if (!split.ok) {
      throw new Error('expected a split');
    }
    expect(contentOf(split.moved)).toEqual([paragraph(text('part.')), paragraph(text('Second'))]);
    expect(contentOf(split.kept)).toEqual([paragraph(text('First  part.'))]);
  });

  it('says there is nothing to move for an empty selection, and for an account with no text', () => {
    expect(splitAccount(ACCOUNT, { from: 5, to: 5 })).toEqual({ ok: false, reason: 'nothing' });
    expect(splitAccount(ACCOUNT, { from: 9, to: 4 })).toEqual({ ok: false, reason: 'nothing' });
    expect(splitAccount(field(paragraph()), null)).toEqual({ ok: false, reason: 'nothing' });
  });

  it('refuses a range that does not sit in text', () => {
    const two = field(paragraph(text('First.')), paragraph(text('Second.')));
    // Position 8 is between the paragraphs.
    expect(splitAccount(two, { from: 8, to: 12 })).toEqual({ ok: false, reason: 'invalid' });
  });
});
