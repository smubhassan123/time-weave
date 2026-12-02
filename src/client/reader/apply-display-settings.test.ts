import { describe, expect, it } from 'vitest';

import { applyDisplaySettings } from './apply-display-settings';

describe('applyDisplaySettings', () => {
  it('sets one data attribute per setting', () => {
    const attributes: Record<string, string> = {};
    applyDisplaySettings(
      {
        setAttribute: (name, value) => {
          attributes[name] = value;
        },
      },
      { dates: 'ce', ages: 'solar', honorific: 'english', names: 'both', theme: 'dark' },
    );
    expect(attributes).toEqual({
      'data-dates': 'ce',
      'data-ages': 'solar',
      'data-honorific': 'english',
      'data-names': 'both',
      'data-theme': 'dark',
    });
  });
});
