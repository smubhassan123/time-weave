import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WARM_BUDGET_MS, WARM_LIVES, WARM_PARALLEL, warmRelease } from './warm-release';

const mocks = vi.hoisted(() => ({
  home: vi.fn(),
  lives: vi.fn(),
  suggested: vi.fn(),
  suggestedPeople: vi.fn(),
  periods: vi.fn(),
  timeline: vi.fn(),
  person: vi.fn(),
  opening: vi.fn(),
}));

vi.mock('./current-home', () => ({ getReleaseHome: mocks.home }));
vi.mock('./current-lives', () => ({ getReleaseLives: mocks.lives }));
vi.mock('./current-suggested-weaves', () => ({
  getReleaseSuggestedWeaves: mocks.suggested,
  getReleaseSuggestedPeopleWeaves: mocks.suggestedPeople,
}));
vi.mock('./current-release-timeline', () => ({ getReleaseTimeline: mocks.timeline }));
vi.mock('./current-weave-periods', () => ({ getReleaseWeavePeriods: mocks.periods }));
vi.mock('./read-person', () => ({ getLifePerson: mocks.person }));
vi.mock('./read-life', () => ({ readLifeOpening: mocks.opening }));

const card = (id: string, events: number) => ({ id, events });
/** 30 lives: `p1`..`p25` people with 100 down to 76 events, then 5 polities with 1 event each. */
const lives = {
  release: 3,
  tabs: [
    {
      type: 'person',
      lives: Array.from({ length: 25 }, (_, index) => card(`p${String(index + 1)}`, 100 - index)),
    },
    {
      type: 'polity',
      lives: Array.from({ length: 5 }, (_, index) => card(`k${String(index)}`, 1)),
    },
  ],
};

let metric: Record<string, unknown> | undefined;
let warned: string[];

beforeEach(() => {
  for (const mock of Object.values(mocks)) {
    mock.mockReset();
    mock.mockResolvedValue(undefined);
  }
  mocks.lives.mockResolvedValue(lives);
  metric = undefined;
  warned = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((line) => {
    metric = JSON.parse(String(line)) as Record<string, unknown>;
    return true;
  });
  vi.spyOn(console, 'warn').mockImplementation((message: string) => {
    warned.push(message);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('warming a release', () => {
  it('reads the home page, the page of all lives, and the pages of the lives with the most events', async () => {
    await warmRelease(3);
    expect(mocks.home).toHaveBeenCalledWith(3);
    expect(mocks.lives).toHaveBeenCalledWith(3);
    expect(mocks.suggested).toHaveBeenCalledWith(3);
    // Weave v2's landing reads, under their own keys.
    expect(mocks.suggestedPeople).toHaveBeenCalledWith(3);
    expect(mocks.periods).toHaveBeenCalledWith(3);
    // The timeline of the release's events (M94): the list of everyone's events and the periods' counts.
    expect(mocks.timeline).toHaveBeenCalledWith(3);
    const warmed = mocks.person.mock.calls.map(([, id]) => id as string);
    expect(warmed).toEqual(
      Array.from({ length: WARM_LIVES }, (_, index) => `p${String(index + 1)}`),
    );
    expect(mocks.opening.mock.calls.map(([, id]) => id as string)).toEqual(warmed);
    expect(mocks.opening).toHaveBeenCalledWith(3, 'p1');
    expect(metric).toMatchObject({
      metric: 'release_warm',
      release: 3,
      done: 6 + 2 * WARM_LIVES,
      failed: 0,
      skipped: 0,
    });
    expect(warned).toEqual([]);
  });

  it('picks the same lives for the same release: ties keep the order of the kinds', async () => {
    mocks.lives.mockResolvedValue({
      release: 3,
      tabs: [
        { type: 'person', lives: [card('b', 5), card('a', 5)] },
        { type: 'polity', lives: [card('c', 5), card('d', 9)] },
      ],
    });
    await warmRelease(3);
    expect(mocks.person.mock.calls.map(([, id]) => id as string)).toEqual(['d', 'b', 'a', 'c']);
  });

  it('never has more than a few reads running at once', async () => {
    let running = 0;
    let most = 0;
    const slow = async () => {
      running += 1;
      most = Math.max(most, running);
      await Promise.resolve();
      await Promise.resolve();
      running -= 1;
    };
    mocks.person.mockImplementation(slow);
    mocks.opening.mockImplementation(slow);
    await warmRelease(3);
    expect(most).toBe(WARM_PARALLEL);
  });

  it('stops starting reads once the time budget is spent, and says how many were left', async () => {
    let time = 0;
    mocks.person.mockImplementation(() => {
      time += WARM_BUDGET_MS / 4;
      return Promise.resolve();
    });
    await warmRelease(3, () => time);
    // Each person read costs a quarter of the budget, so only the first reads start.
    expect(mocks.person.mock.calls.length).toBeLessThan(WARM_LIVES);
    expect(mocks.person.mock.calls.length).toBeGreaterThan(0);
    expect(metric).toMatchObject({ failed: 0 });
    expect(Number(metric?.skipped)).toBe(
      2 * WARM_LIVES - mocks.person.mock.calls.length - mocks.opening.mock.calls.length,
    );
  });

  it('reads nothing past the budget when the home page and the lives already used it', async () => {
    let time = 0;
    mocks.lives.mockImplementation(() => {
      time += WARM_BUDGET_MS;
      return Promise.resolve(lives);
    });
    await warmRelease(3, () => time);
    expect(mocks.person).not.toHaveBeenCalled();
    expect(metric).toMatchObject({ done: 2, skipped: 2 * WARM_LIVES + 4 });
  });

  it('logs a read that fails, ignores it, and goes on with the rest', async () => {
    mocks.home.mockRejectedValue(new Error('database is down'));
    mocks.person.mockImplementation((_release: number, id: string) =>
      id === 'p2' ? Promise.reject(new Error('timeout')) : Promise.resolve(),
    );
    await expect(warmRelease(3)).resolves.toBeUndefined();
    expect(warned).toEqual([
      'Warming release 3 failed: database is down',
      'Warming release 3 failed: timeout',
    ]);
    expect(mocks.opening).toHaveBeenCalledTimes(WARM_LIVES);
    expect(metric).toMatchObject({ failed: 2, done: 2 * WARM_LIVES + 4 });
  });

  it('warms no life when the lives cannot be read, and does not throw', async () => {
    mocks.lives.mockRejectedValue('gone');
    await expect(warmRelease(3)).resolves.toBeUndefined();
    expect(mocks.person).not.toHaveBeenCalled();
    expect(warned).toEqual(['Warming release 3 failed: gone']);
  });
});
