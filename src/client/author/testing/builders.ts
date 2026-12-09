import { AXIS_POLICY_ID } from '@/shared/calendar';
import type { AuthoredRule, EntityEditorData, TimingRule } from '@/shared/model';
import { normalizeProductRule } from '@/shared/model';

export const ENTITY_ID = '00000000-0000-4000-8000-0000000000e1';
export const LIFESPAN_ID = '00000000-0000-4000-8000-0000000000e2';
export const BIRTH_RULE_ID = '00000000-0000-4000-8000-0000000000a1';
export const AGE_RULE_ID = '00000000-0000-4000-8000-0000000000a2';
export const SOURCE_ID = '00000000-0000-4000-8000-0000000000b1';

/** "Born between 572 and 574 CE (Julian)": the date rule on the birth of the lifespan. */
export const birthRule: TimingRule = normalizeProductRule({
  kind: 'endpoint_date',
  x: { eventId: LIFESPAN_ID, endpoint: 'start' },
  date: {
    originalText: 'between 572 CE and 574 CE',
    normalizationState: 'normalized',
    normalizationPolicyVersion: AXIS_POLICY_ID,
    definition: {
      original: {
        form: 'window',
        calendar: 'julian',
        from: { year: 572 },
        to: { year: 574 },
      },
      bound: {
        lower: '-44116444800',
        lowerInclusive: true,
        upper: '-44021750400',
        upperInclusive: false,
      },
      approximate: false,
    },
  },
});

/** "Died aged 63, in lunar years". */
export const ageRule: TimingRule = normalizeProductRule({
  kind: 'calendar_years_after',
  from: { eventId: LIFESPAN_ID, endpoint: 'start' },
  to: { eventId: LIFESPAN_ID, endpoint: 'end' },
  years: 63,
  calendar: 'hijri',
  form: 'age',
});

export const storedBirth: AuthoredRule = {
  ruleId: BIRTH_RULE_ID,
  rule: birthRule,
  citations: [{ sourceId: SOURCE_ID }],
};
export const storedAge: AuthoredRule = { ruleId: AGE_RULE_ID, rule: ageRule, citations: [] };
export const storedRules: AuthoredRule[] = [storedBirth, storedAge];

/** A saved person with a birth window and an age at death, as the editor loads it. */
export function savedPerson(patch: Partial<EntityEditorData> = {}): EntityEditorData {
  return {
    id: ENTITY_ID,
    entityType: 'person',
    readiness: 'draft',
    pin: null,
    lifespanEventId: LIFESPAN_ID,
    revision: 1,
    aboutDraft: null,
    assetFiles: [],
    version: {
      entityId: ENTITY_ID,
      displayName: 'Abu Bakr',
      names: {
        version: 1,
        ism: 'ʿAbd Allāh',
        kunya: 'Abū Bakr',
        laqab: 'al-Ṣiddīq',
        arabic: 'أبو بكر',
        english: 'Abu Bakr',
      },
      aliases: ['al-ʿAtīq'],
      summary: 'A cloth merchant of Mecca.',
      about: null,
      isOngoing: false,
      honorificKey: 'companion',
      avatarKey: null,
      imageryPolicy: 'default',
    },
    citations: [{ sourceId: SOURCE_ID }],
    rules: storedRules,
    others: [],
    ...patch,
  };
}
