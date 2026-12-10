import { describe, expect, it } from 'vitest';

import { readAsId } from './use-pane-event';

describe('the life an event is read as in the pane', () => {
  const inEvent = ['a', 'b'];

  it('is the life the address names when it takes part in the event', () => {
    expect(readAsId('b', inEvent)).toBe('b');
  });

  it('is none for everyone, for a life that is not in the event, and when the address names none', () => {
    expect(readAsId('everyone', inEvent)).toBeNull();
    expect(readAsId('c', inEvent)).toBeNull();
    expect(readAsId(null, inEvent)).toBeNull();
    expect(readAsId('a', [])).toBeNull();
  });
});
