import { describe, expect, it } from 'vitest';

import {
  entityVersionSchema,
  eventVersionSchema,
  featuredComparisonVersionSchema,
  participationVersionSchema,
  placeVersionSchema,
  readingPathItemSchema,
  readingPathVersionSchema,
  roleSchema,
  roleTimingPropertySchema,
  roleWording,
  sourceVersionSchema,
  stepPerspective,
} from './content';
import { RICH_TEXT_SCHEMA_VERSION } from './rich-text';
import { uuid } from './testing/ids';

const story = {
  schemaVersion: RICH_TEXT_SCHEMA_VERSION,
  doc: { type: 'doc', content: [{ type: 'paragraph' }] },
};
const heading = {
  schemaVersion: RICH_TEXT_SCHEMA_VERSION,
  doc: { type: 'doc', content: [{ type: 'heading', attrs: { level: 2 } }] },
};

const entity = {
  entityId: uuid(1),
  displayName: 'Abu Bakr',
  names: { version: 1, parts: [] },
  aliases: ['al-Siddiq'],
  summary: null,
  about: story,
  isOngoing: false,
  honorificKey: 'companion',
  avatarKey: null,
  imageryPolicy: 'default',
};

const event = {
  eventId: uuid(2),
  title: 'Hijra',
  titleAr: null,
  summary: null,
  body: null,
  kind: 'duration',
  displayClass: 'period',
  placeId: null,
  look: 'default',
};

const participation = {
  entityId: uuid(1),
  eventId: uuid(2),
  roleKey: 'stayed-behind',
  roleLabel: null,
  headline: 'Stayed behind in Mecca',
  narrative: { schemaVersion: 1, doc: { type: 'doc', content: [{ type: 'paragraph' }] } },
  editorialOrder: 0,
  impliedRulesEnabled: true,
};

describe('entity version', () => {
  it('accepts a valid entity, an ongoing one, and names the conventions will validate', () => {
    expect(entityVersionSchema.safeParse(entity).success).toBe(true);
    expect(entityVersionSchema.safeParse({ ...entity, isOngoing: true }).success).toBe(true);
    expect(
      entityVersionSchema.safeParse({ ...entity, names: { version: 7, anything: [1, 2] } }).success,
    ).toBe(true);
  });

  it('needs a version in the names payload', () => {
    expect(entityVersionSchema.safeParse({ ...entity, names: {} }).success).toBe(false);
    expect(entityVersionSchema.safeParse({ ...entity, names: { version: 0 } }).success).toBe(false);
  });

  it('rejects a blank name, a bad honorific key, and unknown fields', () => {
    expect(entityVersionSchema.safeParse({ ...entity, displayName: '  ' }).success).toBe(false);
    expect(entityVersionSchema.safeParse({ ...entity, honorificKey: 'Bad Key' }).success).toBe(
      false,
    );
    expect(entityVersionSchema.safeParse({ ...entity, extra: 1 }).success).toBe(false);
  });

  it('checks the About against the story field', () => {
    expect(entityVersionSchema.safeParse({ ...entity, about: heading }).success).toBe(true);
    expect(
      entityVersionSchema.safeParse({
        ...entity,
        about: { ...story, doc: { type: 'doc', content: [{ type: 'html' }] } },
      }).success,
    ).toBe(false);
  });
});

describe('event version', () => {
  it('accepts every display class on a duration', () => {
    for (const displayClass of ['event', 'period', 'phase', 'tenure', 'residence', 'lifespan']) {
      expect(eventVersionSchema.safeParse({ ...event, displayClass }).success).toBe(true);
    }
  });

  it('lets a momentary event be an "event" only', () => {
    const momentary = { ...event, kind: 'momentary' };
    expect(eventVersionSchema.safeParse({ ...momentary, displayClass: 'event' }).success).toBe(
      true,
    );
    for (const displayClass of ['period', 'phase', 'tenure', 'residence', 'lifespan']) {
      expect(eventVersionSchema.safeParse({ ...momentary, displayClass }).success).toBe(false);
    }
  });

  it('rejects an unknown kind and class', () => {
    expect(eventVersionSchema.safeParse({ ...event, kind: 'instant' }).success).toBe(false);
    expect(eventVersionSchema.safeParse({ ...event, displayClass: 'era' }).success).toBe(false);
  });
});

describe('participation version', () => {
  it('accepts a participation with and without a narrative', () => {
    expect(participationVersionSchema.safeParse(participation).success).toBe(true);
    expect(
      participationVersionSchema.safeParse({ ...participation, narrative: null, headline: null })
        .success,
    ).toBe(true);
  });

  it('limits a headline to 200 characters and a narrative to the account tools', () => {
    expect(
      participationVersionSchema.safeParse({ ...participation, headline: 'a'.repeat(200) }).success,
    ).toBe(true);
    expect(
      participationVersionSchema.safeParse({ ...participation, headline: 'a'.repeat(201) }).success,
    ).toBe(false);
    expect(
      participationVersionSchema.safeParse({ ...participation, narrative: heading }).success,
    ).toBe(false);
  });

  it('rejects a role key that is not a key', () => {
    expect(
      participationVersionSchema.safeParse({ ...participation, roleKey: 'Stayed Behind' }).success,
    ).toBe(false);
  });
});

describe('roles', () => {
  const role = {
    key: 'commander',
    label: 'Commander',
    labelAr: null,
    timingProperty: 'exists_during',
    isBuiltin: true,
  };

  it('accepts each timing property of plan 2.4 and no other', () => {
    for (const timingProperty of [
      'exists_during',
      'ends_in_event',
      'begins_in_event',
      'after_end',
      'none',
    ]) {
      expect(roleSchema.safeParse({ ...role, timingProperty }).success).toBe(true);
    }
    expect(roleTimingPropertySchema.options).toHaveLength(5);
    expect(roleSchema.safeParse({ ...role, timingProperty: 'always' }).success).toBe(false);
  });
});

describe('how a role is worded', () => {
  const role = { label: 'Commander' };

  it('is the participation’s own label, else the role’s, else the key', () => {
    expect(roleWording('Led the left wing', role, 'commander')).toBe('Led the left wing');
    expect(roleWording(null, role, 'commander')).toBe('Commander');
    expect(roleWording(undefined, role, 'commander')).toBe('Commander');
    expect(roleWording(null, undefined, 'commander')).toBe('commander');
  });

  it('takes a blank own label as none, and trims one that is not', () => {
    expect(roleWording('   ', role, 'commander')).toBe('Commander');
    expect(roleWording('  Scout ', role, 'commander')).toBe('Scout');
  });
});

describe('sources and places', () => {
  it('accepts a source and rejects a bad kind or a non-http url', () => {
    const source = {
      kind: 'book',
      title: 'Al-Tabari',
      author: null,
      locator: 'vol. 3',
      assetId: null,
      url: 'https://example.com/x',
      note: null,
    };
    expect(sourceVersionSchema.safeParse(source).success).toBe(true);
    expect(sourceVersionSchema.safeParse({ ...source, kind: 'tweet' }).success).toBe(false);
    expect(sourceVersionSchema.safeParse({ ...source, url: 'javascript:alert(1)' }).success).toBe(
      false,
    );
  });

  it('accepts a place with both or neither coordinate', () => {
    const place = { name: 'Mecca', originalScriptName: 'مكة', approxLat: 21.4, approxLon: 39.8 };
    expect(placeVersionSchema.safeParse(place).success).toBe(true);
    expect(
      placeVersionSchema.safeParse({ ...place, approxLat: null, approxLon: null }).success,
    ).toBe(true);
    expect(placeVersionSchema.safeParse({ ...place, approxLon: null }).success).toBe(false);
    expect(placeVersionSchema.safeParse({ ...place, approxLat: 91 }).success).toBe(false);
  });
});

describe('reading paths', () => {
  it('accepts a path with a perspective, and items that override it', () => {
    expect(
      readingPathVersionSchema.safeParse({
        title: 'The life of Ali',
        summary: null,
        perspectiveEntityId: uuid(1),
      }).success,
    ).toBe(true);
    const item = {
      itemId: uuid(3),
      position: 0,
      eventId: uuid(2),
      endpoint: null,
      narrative: { schemaVersion: 1, doc: { type: 'doc', content: [{ type: 'paragraph' }] } },
      perspectiveEntityId: uuid(4),
    };
    expect(readingPathItemSchema.safeParse(item).success).toBe(true);
    expect(readingPathItemSchema.safeParse({ ...item, endpoint: 'end' }).success).toBe(true);
    expect(readingPathItemSchema.safeParse({ ...item, endpoint: 'middle' }).success).toBe(false);
    expect(readingPathItemSchema.safeParse({ ...item, position: -1 }).success).toBe(false);
    expect(readingPathItemSchema.safeParse({ ...item, narrative: heading }).success).toBe(false);
  });
});

describe('whose eyes a step is read through', () => {
  const path = { perspectiveEntityId: uuid(1) };

  it('is the step’s own perspective when it has one, over the path’s', () => {
    expect(stepPerspective(path, { perspectiveEntityId: uuid(2) })).toBe(uuid(2));
  });

  it('is the path’s when the step has none, and no one when neither has', () => {
    expect(stepPerspective(path, { perspectiveEntityId: null })).toBe(uuid(1));
    expect(
      stepPerspective({ perspectiveEntityId: null }, { perspectiveEntityId: null }),
    ).toBeNull();
  });
});

describe('featured comparisons', () => {
  const comparison = {
    title: 'Two lives',
    summary: null,
    entityIds: [uuid(1), uuid(2)],
    mode: 'lanes',
    viewWindow: null,
    displayCalendars: ['hijri', 'ce'],
  };

  it('accepts lives in lane order, a window or none, and one or two calendars', () => {
    expect(featuredComparisonVersionSchema.safeParse(comparison).success).toBe(true);
    const window = { lower: '0', lowerInclusive: true, upper: '10', upperInclusive: false };
    expect(
      featuredComparisonVersionSchema.safeParse({ ...comparison, viewWindow: window }).success,
    ).toBe(true);
    expect(
      featuredComparisonVersionSchema.safeParse({ ...comparison, displayCalendars: ['ce'] })
        .success,
    ).toBe(true);
  });

  it('refuses no lives, a life twice, no calendar, and a window that starts after it ends', () => {
    const bad = (change: object) =>
      featuredComparisonVersionSchema.safeParse({ ...comparison, ...change }).success;
    expect(bad({ entityIds: [] })).toBe(false);
    expect(bad({ entityIds: [uuid(1), uuid(1)] })).toBe(false);
    expect(bad({ displayCalendars: [] })).toBe(false);
    expect(bad({ displayCalendars: ['ce', 'ce'] })).toBe(false);
    expect(bad({ mode: 'stacked' })).toBe(false);
    expect(
      bad({ viewWindow: { lower: '10', lowerInclusive: true, upper: '0', upperInclusive: true } }),
    ).toBe(false);
  });
});
