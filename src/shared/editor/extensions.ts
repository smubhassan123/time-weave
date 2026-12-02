import { type AnyExtension, Mark, Node } from '@tiptap/core';

import { RICH_TEXT_FIELDS } from '@/shared/model';

/**
 * One Tiptap extension per node and mark of plan 7.10, defining the ProseMirror schema only.
 * The editor UI (M27) reuses these and adds node views and input rules; the renderer (M26c)
 * does not use them. The checks are the Zod schemas in the model: ProseMirror leaves out
 * unknown attributes instead of rejecting them, so validation never relies on it.
 *
 * Attributes are `rendered: false`: names, honorifics, and ids are stored in the document and
 * never written into HTML by the schema.
 */

export type RichTextField = keyof typeof RICH_TEXT_FIELDS;
type NodeName = (typeof RICH_TEXT_FIELDS.story.nodes)[number];
type MarkName = (typeof RICH_TEXT_FIELDS.story.marks)[number];

/**
 * A required attribute: ProseMirror throws when the document does not supply it. Tiptap drops
 * the default only when it is explicitly `undefined`.
 */
const required = { default: undefined, isRequired: true, rendered: false } as const;
const optional = { default: null, rendered: false } as const;

/** An atom of the given kind, shown as `data-type` markup that pasting can recognize. */
function atom(name: string, group: 'block' | 'inline', attributes: Record<string, object>) {
  const tag = group === 'inline' ? 'span' : 'div';
  return Node.create({
    name,
    group,
    inline: group === 'inline',
    atom: true,
    selectable: true,
    addAttributes: () => attributes,
    parseHTML: () => [{ tag: `${tag}[data-type="${name}"]` }],
    renderHTML: () => [tag, { 'data-type': name }],
  });
}

const listItem = Node.create({
  name: 'listItem',
  content: 'paragraph+',
  parseHTML: () => [{ tag: 'li' }],
  renderHTML: () => ['li', 0],
});

const NODE_EXTENSIONS: Record<NodeName, AnyExtension> = {
  doc: Node.create({ name: 'doc', topNode: true, content: 'block+' }),
  paragraph: Node.create({
    name: 'paragraph',
    group: 'block',
    content: 'inline*',
    parseHTML: () => [{ tag: 'p' }],
    renderHTML: () => ['p', 0],
  }),
  text: Node.create({ name: 'text', group: 'inline' }),
  // Only `##` and `###` exist: a pasted `h1` or `h4` becomes a paragraph.
  heading: Node.create({
    name: 'heading',
    group: 'block',
    content: 'inline*',
    addAttributes: () => ({ level: { default: 2, rendered: false } }),
    parseHTML: () => [
      { tag: 'h2', attrs: { level: 2 } },
      { tag: 'h3', attrs: { level: 3 } },
    ],
    renderHTML: ({ node }) => {
      const level: unknown = node.attrs.level;
      return [level === 3 ? 'h3' : 'h2', 0];
    },
  }),
  bulletList: Node.create({
    name: 'bulletList',
    group: 'block',
    content: 'listItem+',
    parseHTML: () => [{ tag: 'ul' }],
    renderHTML: () => ['ul', 0],
  }),
  orderedList: Node.create({
    name: 'orderedList',
    group: 'block',
    content: 'listItem+',
    parseHTML: () => [{ tag: 'ol' }],
    renderHTML: () => ['ol', 0],
  }),
  listItem,
  entityMention: atom('entityMention', 'inline', { entityId: required }),
  honorific: atom('honorific', 'inline', { key: required }),
  citation: atom('citation', 'inline', { sourceId: required, locator: optional }),
  quotation: atom('quotation', 'block', {
    translation: required,
    original: optional,
    reference: optional,
  }),
  image: atom('image', 'block', {
    assetId: required,
    caption: optional,
    classification: optional,
    width: required,
  }),
  video: atom('video', 'block', {
    provider: required,
    videoId: required,
    start: required,
    end: optional,
  }),
};

const MARK_EXTENSIONS: Record<MarkName, AnyExtension> = {
  bold: Mark.create({
    name: 'bold',
    parseHTML: () => [{ tag: 'strong' }, { tag: 'b' }],
    renderHTML: () => ['strong', 0],
  }),
  italic: Mark.create({
    name: 'italic',
    parseHTML: () => [{ tag: 'em' }, { tag: 'i' }],
    renderHTML: () => ['em', 0],
  }),
  // A link to an event: it stores the event id, never a URL.
  eventRef: Mark.create({
    name: 'eventRef',
    inclusive: false,
    addAttributes: () => ({ eventId: required }),
    parseHTML: () => [{ tag: 'span[data-type="eventRef"]' }],
    renderHTML: () => ['span', { 'data-type': 'eventRef' }, 0],
  }),
};

/** The extensions of one field: exactly the nodes and marks `RICH_TEXT_FIELDS` lists for it. */
export function extensionsFor(field: RichTextField): AnyExtension[] {
  const { nodes, marks } = RICH_TEXT_FIELDS[field];
  return [...nodes.map((name) => NODE_EXTENSIONS[name]), ...marks.map((m) => MARK_EXTENSIONS[m])];
}
