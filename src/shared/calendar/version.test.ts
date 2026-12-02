import { describe, expect, it } from 'vitest';

import { AXIS_POLICY_ID } from './axis';
import { getCalendar } from './calendars';
import { CALENDAR_IDS } from './types';
import { NORMALIZER_VERSION } from './version';

describe('NORMALIZER_VERSION', () => {
  it('is recorded as a string', () => {
    expect(NORMALIZER_VERSION).toBe('1');
  });

  // A failure here means a policy changed: bump NORMALIZER_VERSION and update this list.
  it('goes with these policy versions', () => {
    expect([AXIS_POLICY_ID, ...CALENDAR_IDS.map((id) => getCalendar(id).policyVersion)]).toEqual([
      'civil-axis-v1',
      'gregorian-v1',
      'julian-v1',
      'hijri-v1',
    ]);
  });
});
