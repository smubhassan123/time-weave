import { describe, expect, it } from 'vitest';

import { weaveSummary } from './share-summary';

const A = '00000000-0000-4000-8000-00000000000a';

const summary = (names: string[], search: string, openedAt = 50) =>
  weaveSummary({ names, search, openedAt });

describe('what a link to the weave shows', () => {
  it('names the lives in view, as a list', () => {
    expect(summary(['Khadījah'], '')[0]).toBe('Khadījah');
    expect(summary(['Khadījah', 'ʿAlī'], '')[0]).toBe('Khadījah and ʿAlī');
    expect(summary(['Khadījah', 'the Prophet ﷺ', 'ʿAlī', 'Abu Bakr'], '')[0]).toBe(
      'Khadījah, the Prophet ﷺ, ʿAlī and Abu Bakr',
    );
    expect(summary([], '')[0]).toBe('');
  });

  it('says how much time is in view at the zoom of the address, with the choices that come along', () => {
    const [, view] = summary(['A'], `?entities=${A}&zoom=0`);
    expect(view).toMatch(/^About \d+ years in view, with your calendar and age choices$/);
    expect(view).not.toBe(summary(['A'], `?entities=${A}&zoom=100`)[1]);
  });

  it('uses the zoom the weave opened at when the address has none, or is not a weave', () => {
    const opened = summary(['A'], `?entities=${A}`, 30)[1];
    expect(summary(['A'], `?entities=${A}&zoom=30`)[1]).toBe(opened);
    expect(summary(['A'], '?zoom=30', 70)[1]).toBe(summary(['A'], '', 70)[1]);
    expect(summary(['A'], `?entities=${A}&zoom=999`, 30)[1]).toBe(opened);
  });
});
