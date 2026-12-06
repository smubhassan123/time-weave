import type { AttentionItem, CheckResponse, Overview } from '@/shared/model';

/** Fixtures for the workspace screen's tests: one item of each kind the attention list holds. */
export const EVENT_ID = '00000000-0000-4000-8000-0000000000e1';
export const PERSON_ID = '00000000-0000-4000-8000-0000000000a1';
export const PATH_ID = '00000000-0000-4000-8000-0000000000b1';
export const RULE_ID = '00000000-0000-4000-8000-0000000000c1';

export const CONSISTENT: CheckResponse = {
  status: 'consistent',
  problems: [],
  contradictions: [],
  pendingRuleIds: [],
};

export const CONTRADICTION: CheckResponse = {
  status: 'contradiction',
  problems: [],
  contradictions: [
    {
      groupId: 'group-1',
      eventIds: [EVENT_ID],
      rules: [{ id: RULE_ID, revision: 1 }],
      chain: { steps: [], ruleIds: [RULE_ID] },
      message: 'The timing rules around The Trench cannot all hold together',
    },
  ],
  pendingRuleIds: [],
};

const ruleless = { rules: [] };

/** One row of every kind, each with the target its link must lead to. */
export const ATTENTION: AttentionItem[] = [
  {
    kind: 'clash',
    title: 'The Trench',
    detail: 'These rules cannot all be true together:',
    target: { type: 'event', id: EVENT_ID },
    rules: [
      { text: 'The rule “Shawwāl 5 AH” on “The Trench”', target: { type: 'event', id: EVENT_ID } },
      { text: 'Ali’s lifespan', target: { type: 'entity', id: PERSON_ID } },
      { text: 'A rule that is no longer in the workspace', target: null },
    ],
  },
  {
    kind: 'draft_link',
    title: 'Siege',
    detail: 'is a draft',
    target: { type: 'event', id: EVENT_ID },
    ...ruleless,
  },
  {
    kind: 'draft_mention',
    title: 'Salman',
    detail: 'is a draft',
    target: { type: 'entity', id: PERSON_ID },
    ...ruleless,
  },
  {
    kind: 'image',
    title: 'The Trench',
    detail: 'no caption',
    target: { type: 'event', id: EVENT_ID },
    ...ruleless,
  },
  {
    kind: 'problem',
    title: 'The Road',
    detail: 'is archived',
    target: { type: 'reading_path', id: PATH_ID },
    ...ruleless,
  },
  {
    kind: 'pending',
    title: 'Basrah',
    detail: 'Saved as “4th year”',
    target: { type: 'event', id: EVENT_ID },
    ...ruleless,
  },
  {
    kind: 'name_as_text',
    title: 'The story of “Badr”',
    detail: '“Ali” reads as a name',
    target: { type: 'event', id: EVENT_ID },
    ...ruleless,
  },
  {
    kind: 'honorific',
    title: 'The story of “Badr”',
    detail: 'typed as letters',
    target: { type: 'event', id: EVENT_ID },
    ...ruleless,
  },
  {
    kind: 'unresolved',
    title: 'The story of “Badr”',
    detail: '“Salman” was not matched',
    target: { type: 'event', id: EVENT_ID },
    ...ruleless,
  },
];

export const RELEASES: Overview['releases'] = [
  {
    id: '00000000-0000-4000-8000-000000000f03',
    number: 3,
    notes: 'Third',
    publishedAt: '2026-11-28T10:00:00.000Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000f02',
    number: 2,
    notes: null,
    publishedAt: '2026-11-19T10:00:00.000Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000f01',
    number: 1,
    notes: 'First',
    publishedAt: '2026-11-07T10:00:00.000Z',
  },
];

export const NO_DRAFTS: Overview['changes']['draftCounts'] = {
  entity: 0,
  event: 0,
  passage: 0,
  reading_path: 0,
  featured_comparison: 0,
};

export function overview(patch: Partial<Overview> = {}): Overview {
  return {
    check: CONSISTENT,
    ready: 23,
    drafts: 14,
    attention: [],
    changes: {
      since: 3,
      items: [
        {
          kind: 'event',
          type: 'event',
          id: EVENT_ID,
          title: 'Badr',
          what: 'changed',
          detail: null,
          readiness: 'ready',
        },
        {
          kind: 'person',
          type: 'entity',
          id: PERSON_ID,
          title: 'Ubaydah',
          what: 'new',
          detail: null,
          readiness: 'draft',
        },
      ],
      more: 0,
      draftCounts: { ...NO_DRAFTS, entity: 1 },
    },
    releases: RELEASES,
    ...patch,
  };
}
