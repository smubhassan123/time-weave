import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RepoError } from '@/server/repo';

import {
  getEventAlsoAlive,
  getEventCast,
  getEventReading,
  getLifeContents,
  getPathContents,
  readLifeOpening,
} from './read-life';

const mocks = vi.hoisted(() => ({
  pinned: vi.fn(),
  contents: vi.fn(),
  event: vi.fn(),
  path: vi.fn(),
  people: vi.fn(),
  alive: vi.fn(),
  lives: vi.fn(),
  keys: [] as string[][],
}));

vi.mock('next/cache', () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown, keys: string[]) => {
    mocks.keys = [...mocks.keys, keys];
    return fn;
  },
}));
vi.mock('./deps', () => ({ pinnedRelease: mocks.pinned }));
vi.mock('./reading', () => ({
  getReadingContents: mocks.contents,
  getReadingEvent: mocks.event,
}));
vi.mock('./reading-path', () => ({ getReadingPath: mocks.path }));
vi.mock('./people', () => ({ getEventPeople: mocks.people }));
vi.mock('./also-alive', () => ({ getAlsoAlive: mocks.alive }));
vi.mock('./current-lives', () => ({ getReleaseLives: mocks.lives }));

const notFound = () => new RepoError('not_found', { table: 'releases', operation: 'x' }, 'none');

describe('the reading data of a release', () => {
  beforeEach(() => {
    mocks.pinned.mockReset();
    mocks.contents.mockReset();
    mocks.event.mockReset();
    mocks.path.mockReset();
    mocks.people.mockReset();
    mocks.alive.mockReset();
    mocks.lives.mockReset();
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-3' });
  });

  it('reads the contents of a life in the pinned release, kept per release', async () => {
    mocks.contents.mockResolvedValue({ release: 3 });
    expect(await getLifeContents(3, 'life', 'telling')).toEqual({ release: 3 });
    expect(mocks.pinned).toHaveBeenCalledWith(3);
    expect(mocks.contents).toHaveBeenCalledWith('deps', 'release-3', 'life', 'telling');
    expect(mocks.keys).toContainEqual(['reading-contents', 'local']);
  });

  it('reads the steps of a reading path in the pinned release, kept per release', async () => {
    mocks.path.mockResolvedValue({ release: 3 });
    expect(await getPathContents(3, 'path')).toEqual({ release: 3 });
    expect(mocks.path).toHaveBeenCalledWith('deps', 'release-3', 'path');
    expect(mocks.keys).toContainEqual(['reading-path', 'local']);
    mocks.path.mockRejectedValue(notFound());
    expect(await getPathContents(3, 'gone')).toBeNull();
  });

  it('reads the one end of an event a step of a path is at', async () => {
    mocks.event.mockResolvedValue({ release: 3 });
    await getEventReading(3, 'event', 'someone', null, 'end');
    expect(mocks.event).toHaveBeenCalledWith('deps', 'release-3', 'event', {
      perspective: 'someone',
      life: undefined,
      endpoint: 'end',
    });
  });

  it('reads one event read as someone in the pinned release, kept per release', async () => {
    mocks.event.mockResolvedValue({ release: 3 });
    expect(await getEventReading(3, 'event', 'someone', 'life')).toEqual({ release: 3 });
    expect(mocks.event).toHaveBeenCalledWith('deps', 'release-3', 'event', {
      perspective: 'someone',
      life: 'life',
      endpoint: null,
    });
    expect(mocks.keys).toContainEqual(['reading-event', 'local']);
  });

  it('reads an event as everyone, with no life, when the page names neither', async () => {
    mocks.event.mockResolvedValue({ release: 3 });
    await getEventReading(3, 'event', null, null);
    expect(mocks.event).toHaveBeenCalledWith('deps', 'release-3', 'event', {
      perspective: undefined,
      life: undefined,
      endpoint: null,
    });
  });

  it('reads everyone in an event in the pinned release, kept per release', async () => {
    mocks.people.mockResolvedValue({ release: 3 });
    expect(await getEventCast(3, 'event', 'life')).toEqual({ release: 3 });
    expect(mocks.people).toHaveBeenCalledWith('deps', 'release-3', 'event', 'life');
    expect(mocks.keys).toContainEqual(['event-people', 'local']);
  });

  it('reads who was alive at an event from every life of the release, kept per release', async () => {
    mocks.lives.mockResolvedValue({
      release: 3,
      tabs: [{ type: 'person', lives: [{ id: 'a' }, { id: 'b' }] }],
    });
    mocks.alive.mockResolvedValue([{ id: 'b' }]);
    expect(await getEventAlsoAlive(3, 'event', 'a')).toEqual([{ id: 'b' }]);
    expect(mocks.lives).toHaveBeenCalledWith(3);
    expect(mocks.alive).toHaveBeenCalledWith('deps', 'release-3', {
      eventId: 'event',
      lifeId: 'a',
      candidates: [{ id: 'a' }, { id: 'b' }],
    });
    expect(mocks.keys).toContainEqual(['also-alive', 'local']);
    mocks.alive.mockRejectedValue(notFound());
    expect(await getEventAlsoAlive(3, 'gone', 'a')).toEqual([]);
  });

  it('is null for a release, life, or event that is not there', async () => {
    mocks.pinned.mockRejectedValue(notFound());
    expect(await getLifeContents(9, 'life', 'time')).toBeNull();
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-3' });
    mocks.event.mockRejectedValue(notFound());
    expect(await getEventReading(3, 'event', null, 'life')).toBeNull();
  });

  it('does not hide a failure that is not a missing item', async () => {
    mocks.contents.mockRejectedValue(new Error('database is down'));
    await expect(getLifeContents(3, 'life', 'time')).rejects.toThrow('database is down');
  });

  it('keeps what a life opens to read with: its contents in time order, and its first event read as the life', async () => {
    mocks.contents.mockResolvedValue({
      items: [{ id: 'first' }, { id: 'second' }],
      unplaced: [{ id: 'loose' }],
    });
    mocks.event.mockResolvedValue({ release: 3 });
    await readLifeOpening(3, 'life');
    expect(mocks.contents).toHaveBeenCalledWith('deps', 'release-3', 'life', 'time');
    expect(mocks.event).toHaveBeenCalledWith('deps', 'release-3', 'first', {
      perspective: 'life',
      life: 'life',
      endpoint: null,
    });
  });

  it('reads no event for a life with nothing to read, or one the release lacks', async () => {
    mocks.contents.mockResolvedValue({ items: [], unplaced: [] });
    await readLifeOpening(3, 'empty');
    mocks.contents.mockRejectedValue(notFound());
    await readLifeOpening(3, 'gone');
    expect(mocks.event).not.toHaveBeenCalled();
  });
});
