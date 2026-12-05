import { describe, expect, it } from 'vitest';

import { isolate } from './isolate';

describe('isolate', () => {
  it('wraps the text in a first-strong isolate and its pop, and changes nothing else', () => {
    expect(isolate('Abū Bakr')).toBe('⁨Abū Bakr⁩');
    expect(isolate('أبو بكر').slice(1, -1)).toBe('أبو بكر');
    expect(isolate('')).toBe('⁨⁩');
  });
});
