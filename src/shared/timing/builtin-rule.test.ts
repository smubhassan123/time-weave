import { describe, expect, it } from 'vitest';

import { builtinRuleId, parseBuiltinRuleId } from './builtin-rule';

describe('built-in rule ids', () => {
  it.each(['momentary', 'positive', 'envelope', 'implied'] as const)(
    'reads back the %s rule it wrote',
    (kind) => {
      expect(parseBuiltinRuleId(builtinRuleId(kind, 'abc-123'))).toEqual({
        kind,
        ownerId: 'abc-123',
      });
    },
  );

  it('keeps colons inside the owner id', () => {
    expect(parseBuiltinRuleId('builtin:implied:a:b')).toEqual({ kind: 'implied', ownerId: 'a:b' });
  });

  it('answers null for an author rule and for an id it does not know', () => {
    expect(parseBuiltinRuleId('6a2f0c1e-1111-4111-8111-111111111111')).toBeNull();
    expect(parseBuiltinRuleId('builtin:other:abc')).toBeNull();
    expect(parseBuiltinRuleId('builtin:implied:')).toBeNull();
    expect(parseBuiltinRuleId('builtin:implied')).toBeNull();
  });
});
