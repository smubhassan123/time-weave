import 'server-only';

import { Lexer } from 'marked';

import { canonicalJson } from '@/server/helpers/canonical-hash';
import { assertNever } from '@/shared/helpers';
import { RICH_TEXT_SCHEMA_VERSION } from '@/shared/model';
import type { AccountField, StoryField } from '@/shared/model';

/**
 * Markdown to the stored rich text of a field (plan 7.9, 7.10), for the rich-text columns of an
 * import. The lexer only reads the text: nothing is rendered as HTML, so raw HTML in the file is
 * dropped (its words stay), never stored.
 *
 * A story field keeps what its tools offer: `##` and `###` headings, bullet and numbered lists
 * (a nested list becomes part of its parent list), `>` quotations, bold, italic, and `[[Name]]`
 * mentions. A quotation keeps its Arabic original and its reference when the blockquote has them
 * (`quotationOf`). Everything else keeps its words as plain paragraphs, as pasting does: a link keeps
 * its text, a code span or block, a heading of another level, and a table row become plain text,
 * and a horizontal rule, raw HTML, or an image's markup is dropped. An account (a participation's
 * narrative) offers only bold, italic, and mentions, so a heading, list item, or quotation there is
 * a paragraph of its words.
 */

/** What an `[[Name]]` is: one entity (a mention), or not (it stays plain text and is flagged). */
export type NameLookup = (
  name: string,
) =>
  | { readonly kind: 'one'; readonly entityId: string }
  | { readonly kind: 'ambiguous' }
  | { readonly kind: 'unknown' };

/**
 * The id of the one passage a quotation's reference text ("Qur'an 33:10", as written after the
 * dash) names, or `undefined` when it names none or more than one.
 */
export type PassageLookup = (reference: string) => string | undefined;

export interface Unresolved {
  readonly name: string;
  readonly reason: 'ambiguous' | 'unknown';
}

export interface Converted<F> {
  /** `null` when the Markdown has no words. */
  readonly value: F | null;
  readonly unresolved: readonly Unresolved[];
}

/** The parts of a lexed token this file reads. */
interface Token {
  readonly type: string;
  readonly text?: string;
  readonly tokens?: readonly Token[];
  readonly items?: readonly Token[];
  readonly depth?: number;
  readonly ordered?: boolean;
  readonly header?: readonly Token[];
  readonly rows?: readonly (readonly Token[])[];
}

type Inline = NonNullable<AccountField['doc']['content'][number]['content']>[number];
interface Paragraph {
  readonly type: 'paragraph';
  readonly content: Inline[];
}
interface ListItem {
  readonly type: 'listItem';
  readonly content: Paragraph[];
}
type Block =
  | Paragraph
  | { readonly type: 'heading'; readonly attrs: { readonly level: 2 | 3 }; content: Inline[] }
  | { readonly type: 'bulletList' | 'orderedList'; readonly content: ListItem[] }
  | { readonly type: 'quotation'; readonly attrs: QuotationAttrs };

interface QuotationAttrs {
  readonly translation: string;
  readonly original?: string;
  readonly reference?: { readonly text: string };
  readonly passageId?: string;
}

interface Run {
  readonly text: string;
  readonly bold: boolean;
  readonly italic: boolean;
}

const MENTION = /\[\[([^[\]]+)\]\]/gu;

/** The words of inline tokens, with the bold and italic they sit in. Markup that has no words is dropped. */
function runsOf(tokens: readonly Token[], bold = false, italic = false): Run[] {
  return tokens.flatMap((token): Run[] => {
    switch (token.type) {
      case 'strong':
        return runsOf(token.tokens ?? [], true, italic);
      case 'em':
        return runsOf(token.tokens ?? [], bold, true);
      case 'del':
      case 'link':
        return runsOf(token.tokens ?? [], bold, italic);
      case 'br':
        return [{ text: ' ', bold, italic }];
      case 'text':
      case 'escape':
      case 'codespan':
      case 'image':
        return token.tokens === undefined
          ? [{ text: token.text ?? '', bold, italic }]
          : runsOf(token.tokens, bold, italic);
      default:
        return [];
    }
  });
}

/** Neighbouring runs with the same marks are one, line breaks are spaces, and the ends are trimmed. */
function tidy(runs: readonly Run[]): Run[] {
  const merged: Run[] = [];
  for (const run of runs) {
    const last = merged.at(-1);
    const text = run.text.replace(/\s+/gu, ' ');
    if (last?.bold === run.bold && last.italic === run.italic) {
      merged[merged.length - 1] = { ...last, text: last.text + text };
    } else {
      merged.push({ ...run, text });
    }
  }
  const first = merged[0];
  if (first !== undefined) {
    merged[0] = { ...first, text: first.text.trimStart() };
  }
  const last = merged.at(-1);
  if (last !== undefined) {
    merged[merged.length - 1] = { ...last, text: last.text.trimEnd() };
  }
  return merged.filter((run) => run.text !== '');
}

const plainText = (tokens: readonly Token[]): string =>
  tidy(runsOf(tokens))
    .map((run) => run.text)
    .join('');

interface Context {
  readonly lookup: NameLookup;
  readonly passages: PassageLookup;
  readonly unresolved: Unresolved[];
}

/** Text with its marks, as text nodes, and each `[[Name]]` as a mention when it names one entity. */
function inlineOf(tokens: readonly Token[], context: Context): Inline[] {
  const marked = (run: Run) => {
    const marks = [
      ...(run.bold ? [{ type: 'bold' as const }] : []),
      ...(run.italic ? [{ type: 'italic' as const }] : []),
    ];
    return marks.length === 0 ? {} : { marks };
  };
  const nodes: Inline[] = [];
  for (const run of tidy(runsOf(tokens))) {
    // Text next to text with the same marks is one node, such as a name left as plain text.
    const plain = (text: string) => {
      const last = nodes.at(-1);
      if (text === '') {
        return;
      }
      if (last?.type === 'text' && canonicalJson(last.marks) === canonicalJson(marked(run).marks)) {
        nodes[nodes.length - 1] = { ...last, text: last.text + text };
      } else {
        nodes.push({ type: 'text', text, ...marked(run) });
      }
    };
    let from = 0;
    for (const match of run.text.matchAll(MENTION)) {
      plain(run.text.slice(from, match.index));
      const name = (match[1] ?? '').trim();
      const found = context.lookup(name);
      if (found.kind === 'one') {
        nodes.push({ type: 'entityMention', attrs: { entityId: found.entityId } });
      } else {
        context.unresolved.push({ name, reason: found.kind });
        plain(match[0]);
      }
      from = match.index + match[0].length;
    }
    plain(run.text.slice(from));
  }
  return nodes;
}

const paragraphOf = (tokens: readonly Token[], context: Context): Paragraph[] => {
  const content = inlineOf(tokens, context);
  return content.length === 0 ? [] : [{ type: 'paragraph', content }];
};

/** Every paragraph of a list item, then the items of the lists inside it as items of their own. */
function itemsOf(list: Token, context: Context): ListItem[] {
  return (list.items ?? []).flatMap((item): ListItem[] => {
    const own = (item.tokens ?? []).filter(
      (token) => token.type === 'text' || token.type === 'paragraph',
    );
    const nested = (item.tokens ?? []).filter((token) => token.type === 'list');
    const content = own.flatMap((token) => paragraphOf(token.tokens ?? [token], context));
    return [
      ...(content.length === 0 ? [] : [{ type: 'listItem' as const, content }]),
      ...nested.flatMap((inner) => itemsOf(inner, context)),
    ];
  });
}

/** The words of a quotation's block, as one text: a quotation holds its translation as plain text. */
function quotedText(tokens: readonly Token[]): string {
  return tokens
    .flatMap((token): string[] => {
      switch (token.type) {
        case 'paragraph':
        case 'text':
          return [plainText(token.tokens ?? [token])];
        case 'blockquote':
          return [quotedText(token.tokens ?? [])];
        case 'list':
          return (token.items ?? []).map((item) => quotedText(item.tokens ?? []));
        default:
          return [];
      }
    })
    .join(' ')
    .replace(MENTION, '$1')
    .trim();
}

/** A line is the Arabic original when it has Arabic letters and no Latin ones. */
const isArabicLine = (line: string): boolean =>
  /\p{Script=Arabic}/u.test(line) && !/\p{Script=Latin}/u.test(line);

/** The last line of a quotation is its reference when it starts with `—`, `–`, or `--`. */
const REFERENCE_LINE = /^(?:—|–|--)\s*(\S.*)$/u;

/** The lines of a blockquote: those of its paragraphs, and the words of anything else as one line. */
function quotedLines(tokens: readonly Token[]): string[] {
  return tokens.flatMap((token) =>
    token.type === 'paragraph' || token.type === 'text'
      ? (token.text ?? '')
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line !== '')
      : [quotedText([token])].filter((line) => line !== ''),
  );
}

/**
 * A `>` quotation. Its lines in Arabic script are the original, a last line starting with a
 * dash is the reference (kept as written, without the dash), and the rest is the translation. A
 * reference that names one passage points the quotation at it. A quotation with no Arabic or
 * reference is a translation only.
 */
function quotationOf(tokens: readonly Token[], context: Context): Block[] {
  const lines = quotedLines(tokens);
  const reference = REFERENCE_LINE.exec(lines.at(-1) ?? '')?.[1]?.trim();
  const body = reference === undefined ? lines : lines.slice(0, -1);
  const original = body.filter(isArabicLine).join(' ');
  const translation = plainText(
    Lexer.lexInline(body.filter((line) => !isArabicLine(line)).join(' ')) as readonly Token[],
  )
    .replace(MENTION, '$1')
    .trim();
  if (translation === '') {
    return [];
  }
  const passageId = reference === undefined ? undefined : context.passages(reference);
  return [
    {
      type: 'quotation',
      attrs: {
        translation,
        ...(original === '' ? {} : { original }),
        ...(reference === undefined ? {} : { reference: { text: reference } }),
        ...(passageId === undefined ? {} : { passageId }),
      },
    },
  ];
}

function blocksOf(tokens: readonly Token[], context: Context): Block[] {
  return tokens.flatMap((token): Block[] => {
    switch (token.type) {
      case 'paragraph':
      case 'text':
        return paragraphOf(token.tokens ?? [token], context);
      case 'heading': {
        const content = inlineOf(token.tokens ?? [], context);
        if (content.length === 0) {
          return [];
        }
        return token.depth === 2 || token.depth === 3
          ? [{ type: 'heading', attrs: { level: token.depth }, content }]
          : [{ type: 'paragraph', content }];
      }
      case 'list': {
        const content = itemsOf(token, context);
        return content.length === 0
          ? []
          : [{ type: token.ordered === true ? 'orderedList' : 'bulletList', content }];
      }
      case 'blockquote':
        return quotationOf(token.tokens ?? [], context);
      case 'code':
        return token.text === undefined || token.text.trim() === ''
          ? []
          : [{ type: 'paragraph', content: [{ type: 'text', text: token.text.trim() }] }];
      case 'table': {
        const rows = [token.header ?? [], ...(token.rows ?? [])];
        return rows.flatMap((cells) =>
          paragraphOf(
            cells.flatMap((cell, at) => [
              ...(at === 0 ? [] : [{ type: 'text', text: ' · ' }]),
              ...(cell.tokens ?? []),
            ]),
            context,
          ),
        );
      }
      default:
        return [];
    }
  });
}

/** What an account keeps of a block: a paragraph of its words. */
function paragraphsOf(block: Block): Paragraph[] {
  switch (block.type) {
    case 'paragraph':
      return [block];
    case 'heading':
      return [{ type: 'paragraph', content: block.content }];
    case 'bulletList':
    case 'orderedList':
      return block.content.flatMap((item) => item.content);
    case 'quotation':
      return [{ type: 'paragraph', content: [{ type: 'text', text: block.attrs.translation }] }];
    default:
      return assertNever(block);
  }
}

function lex(markdown: string, lookup: NameLookup, passages: PassageLookup) {
  const context: Context = { lookup, passages, unresolved: [] };
  const blocks = blocksOf(new Lexer().lex(markdown) as readonly Token[], context);
  return { blocks, unresolved: context.unresolved };
}

/** A story (an entity's or event's body) from Markdown. */
export function markdownToStory(
  markdown: string,
  lookup: NameLookup,
  passages: PassageLookup,
): Converted<StoryField> {
  const { blocks, unresolved } = lex(markdown, lookup, passages);
  const [first, ...rest] = blocks;
  return {
    value:
      first === undefined
        ? null
        : {
            schemaVersion: RICH_TEXT_SCHEMA_VERSION,
            doc: { type: 'doc', content: [first, ...rest] },
          },
    unresolved,
  };
}

/** An account (a participation's narrative) from Markdown. */
export function markdownToAccount(
  markdown: string,
  lookup: NameLookup,
  passages: PassageLookup,
): Converted<AccountField> {
  const { blocks, unresolved } = lex(markdown, lookup, passages);
  const [first, ...rest] = blocks.flatMap(paragraphsOf);
  return {
    value:
      first === undefined
        ? null
        : {
            schemaVersion: RICH_TEXT_SCHEMA_VERSION,
            doc: { type: 'doc', content: [first, ...rest] },
          },
    unresolved,
  };
}
