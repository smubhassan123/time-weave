import { normalizeProductRule } from '@/shared/model';
import type {
  AuthoredRule,
  EventEditorData,
  EventEditorOptions,
  EventListItem,
  SimilarEntityCandidate,
} from '@/shared/model';

/** The event being edited, and the events the tests' rules point at. */
export const EVENT_ID = '00000000-0000-4000-8000-0000000000d1';
export const UHUD_ID = '00000000-0000-4000-8000-0000000000d2';
export const BADR_ID = '00000000-0000-4000-8000-0000000000d3';
export const ALI_LIFE_ID = '00000000-0000-4000-8000-0000000000d4';
export const HIJRA_ID = '00000000-0000-4000-8000-0000000000d5';
export const ALI_ID = '00000000-0000-4000-8000-0000000000d6';
export const EVENT_RULE_ID = '00000000-0000-4000-8000-0000000000a9';

function item(id: string, title: string, patch: Partial<EventListItem> = {}): EventListItem {
  return {
    id,
    title,
    titleAr: null,
    kind: 'duration',
    displayClass: 'event',
    readiness: 'draft',
    lifespanOf: null,
    participantIds: [],
    ...patch,
  };
}

/** The events a rule of the Battle of the Trench can point at. */
export const otherEvents: EventListItem[] = [
  item(UHUD_ID, 'Battle of Uḥud'),
  item(BADR_ID, 'Battle of Badr', { readiness: 'ready' }),
  item(HIJRA_ID, 'The Hijra'),
  item(ALI_LIFE_ID, 'Life of ʿAlī', {
    lifespanOf: { entityType: 'person', name: 'ʿAlī' },
    displayClass: 'lifespan',
  }),
];

export const MECCAN_ID = '00000000-0000-4000-8000-0000000000d7';
export const MEDINAN_ID = '00000000-0000-4000-8000-0000000000d8';
export const ERA_ID = '00000000-0000-4000-8000-0000000000d9';

/** The phases readers' chapters are made of, and a period that is not one. */
export const periodEvents: EventListItem[] = [
  item(ERA_ID, 'The Quraysh years', { displayClass: 'period' }),
  item(MECCAN_ID, 'The Meccan period', { displayClass: 'phase' }),
  item(MEDINAN_ID, 'The Medinan period', { displayClass: 'phase' }),
];

export const PERSON_ID = '00000000-0000-4000-8000-0000000000e1';
export const PERSON2_ID = '00000000-0000-4000-8000-0000000000e2';
export const PARTICIPATION_ID = '00000000-0000-4000-8000-0000000000c1';
export const PARTICIPATION2_ID = '00000000-0000-4000-8000-0000000000c2';
export const SOURCE_ID = '00000000-0000-4000-8000-0000000000b1';
export const PLACE_ID = '00000000-0000-4000-8000-0000000000f1';

/** "The Battle of the Trench began after Uḥud ended." */
export const afterUhud: AuthoredRule = {
  ruleId: EVENT_RULE_ID,
  rule: normalizeProductRule({ kind: 'after', x: EVENT_ID, y: UHUD_ID }),
  citations: [{ sourceId: SOURCE_ID }],
};

/** A saved lasting event with a place, a rule, and two participants. */
export function savedEvent(patch: Partial<EventEditorData> = {}): EventEditorData {
  return {
    id: EVENT_ID,
    readiness: 'draft',
    pin: null,
    revision: 1,
    bodyDraft: null,
    assets: [],
    assetFiles: [],
    version: {
      eventId: EVENT_ID,
      title: 'The Battle of the Trench',
      titleAr: 'غزوة الخندق',
      summary: 'A siege of Medina.',
      body: null,
      kind: 'duration',
      displayClass: 'period',
      placeId: PLACE_ID,
      look: 'vellum',
    },
    citations: [{ sourceId: SOURCE_ID }],
    participations: [
      {
        participationId: PARTICIPATION_ID,
        revision: 1,
        narrativeDraft: null,
        citations: [{ sourceId: SOURCE_ID }],
        version: {
          entityId: PERSON_ID,
          eventId: EVENT_ID,
          roleKey: 'commander',
          roleLabel: null,
          headline: 'Led the defence',
          narrative: null,
          editorialOrder: 0,
          impliedRulesEnabled: true,
        },
      },
      {
        participationId: PARTICIPATION2_ID,
        revision: 1,
        narrativeDraft: null,
        citations: [],
        version: {
          entityId: PERSON2_ID,
          eventId: EVENT_ID,
          roleKey: 'adviser',
          roleLabel: 'Adviser',
          headline: null,
          narrative: null,
          editorialOrder: 1,
          impliedRulesEnabled: false,
        },
      },
    ],
    rules: [afterUhud],
    ...patch,
  };
}

/** A person as the pickers list them. */
function candidateOf(id: string, displayName: string): SimilarEntityCandidate {
  return {
    id,
    entityType: 'person',
    readiness: 'ready',
    displayName,
    aliases: [],
    names: { version: 1, english: displayName },
    summary: null,
    honorificKey: null,
    imageryPolicy: 'default',
  };
}

export function eventOptions(patch: Partial<EventEditorOptions> = {}): EventEditorOptions {
  return {
    roles: [
      { key: 'commander', label: 'Commander', timingProperty: 'exists_during', archived: false },
      {
        key: 'participant',
        label: 'Participant',
        timingProperty: 'exists_during',
        archived: false,
      },
      { key: 'died', label: 'Died', timingProperty: 'ends_in_event', archived: false },
      { key: 'adviser', label: 'Adviser', timingProperty: 'exists_during', archived: true },
    ],
    places: [{ id: PLACE_ID, name: 'Medina' }],
    entities: [candidateOf(PERSON_ID, 'The Prophet'), candidateOf(PERSON2_ID, 'Salmān al-Fārisī')],
    events: otherEvents,
    sources: [{ id: SOURCE_ID, title: 'Al-Ṭabarī, Tārīkh' }],
    catalog: { passages: [], collections: [] },
    ...patch,
  };
}
