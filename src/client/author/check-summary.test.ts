import { describe, expect, it } from 'vitest';

import type {
  CheckResponse,
  Contradiction,
  PublishResponse,
  ValidationProblem,
} from '@/shared/model';

import { summarizeCheck } from './check-summary';
import { describePublish } from './publish-outcome';

const ID = '00000000-0000-4000-8000-000000000001';

const problem: ValidationProblem = {
  code: 'draft',
  item: { type: 'entity', id: ID },
  refers: null,
  message: 'is a draft',
};
const contradiction: Contradiction = {
  groupId: 'g',
  eventIds: [ID],
  rules: [],
  chain: { steps: [], ruleIds: [] },
  message: 'cannot hold',
};

const check = (patch: Partial<CheckResponse>): CheckResponse => ({
  status: 'consistent',
  problems: [],
  contradictions: [],
  pendingRuleIds: [],
  ...patch,
});

describe('summarizeCheck', () => {
  it('says consistent when everything can hold', () => {
    expect(summarizeCheck(check({}))).toEqual({ tone: 'ok', text: 'Consistent' });
  });

  it('counts contradictions and problems, in the singular for one', () => {
    expect(
      summarizeCheck(check({ status: 'contradiction', contradictions: [contradiction] })),
    ).toEqual({ tone: 'warning', text: '1 contradiction' });
    expect(
      summarizeCheck(check({ status: 'invalid', problems: [problem, problem, problem] })),
    ).toEqual({ tone: 'warning', text: '3 problems' });
  });
});

describe('describePublish', () => {
  const operationId = ID;

  it('names the release that went live', () => {
    const published: PublishResponse = {
      status: 'published',
      operationId,
      releaseId: ID,
      number: 13,
      warnings: [],
    };
    expect(describePublish(published)).toBe('Published as release 13.');
    expect(
      describePublish({
        ...published,
        warnings: [{ code: 'cache_purge_failed', message: 'x' }],
      }),
    ).toBe('Published as release 13, with 1 warning.');
  });

  it('says how many problems or contradictions stopped a blocked publish', () => {
    expect(
      describePublish({
        status: 'blocked',
        operationId,
        reason: 'validation',
        problems: [problem, problem],
      }),
    ).toBe('Not published: 2 problems to fix first.');
    expect(
      describePublish({
        status: 'blocked',
        operationId,
        reason: 'contradiction',
        problems: [contradiction],
      }),
    ).toBe('Not published: 1 contradiction to resolve first.');
  });

  it('says a failed publish left the live release alone', () => {
    expect(
      describePublish({
        status: 'failed',
        operationId,
        reason: 'resource_limit',
        message: 'The group is too large.',
        report: {},
      }),
    ).toBe('Publishing failed, and the live release is unchanged. The group is too large.');
  });
});
