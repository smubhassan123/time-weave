/**
 * The ids of the built-in rules the compiler generates (plan 8.2): `builtin:<kind>:<owner id>`,
 * where the owner is the event, author rule, or participation the rule comes from. This is the
 * one place that writes and reads that format, so a conflict's built-in rules can be traced back
 * to the record that caused them.
 */

export type BuiltinRuleKind = 'momentary' | 'positive' | 'envelope' | 'implied';

/** What a built-in rule comes from: an event (`momentary`, `positive`), an author rule (`envelope`), or a participation (`implied`). */
export interface BuiltinRule {
  readonly kind: BuiltinRuleKind;
  readonly ownerId: string;
}

const PREFIX = 'builtin:';
const KINDS: readonly string[] = ['momentary', 'positive', 'envelope', 'implied'];

function isBuiltinKind(kind: string): kind is BuiltinRuleKind {
  return KINDS.includes(kind);
}

export function builtinRuleId(kind: BuiltinRuleKind, ownerId: string): string {
  return `${PREFIX}${kind}:${ownerId}`;
}

/** The kind and owner of a built-in rule id, or `null` for an author rule's id. */
export function parseBuiltinRuleId(id: string): BuiltinRule | null {
  if (!id.startsWith(PREFIX)) {
    return null;
  }
  const rest = id.slice(PREFIX.length);
  const colon = rest.indexOf(':');
  const kind = rest.slice(0, colon);
  const ownerId = rest.slice(colon + 1);
  return colon > 0 && ownerId !== '' && isBuiltinKind(kind) ? { kind, ownerId } : null;
}
