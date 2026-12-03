import { describe, expect, it } from 'vitest';

import { readCount, readStateOf } from '@/shared/model';

import { markRead, readMarks, saveProgress } from './reader-cookie';

const A = '0000000a-0000-4000-8000-000000000000';
const B = '0000000b-0000-4000-8000-000000000000';
const C = '0000000c-0000-4000-8000-000000000000';
const LIFE = '00000000-0000-4000-8000-0000000000a1';

/** Stands in for document.cookie: keeps the "name=value" part of what was set. */
function cookieJar() {
  let stored = '';
  return {
    set: (cookieString: string) => {
      stored = cookieString.split(';')[0] ?? '';
    },
    get: () => stored,
  };
}

/** What opening an event does (`ReadingProgress`): save the place, and mark it read. */
function open(jar: ReturnType<typeof cookieJar>, eventId: string, position: number) {
  saveProgress(
    { scope: 'life', id: LIFE, target: eventId, position, release: 3, title: 'An event' },
    jar.get(),
    jar.set,
    false,
  );
  markRead(eventId, jar.get(), jar.set, false);
}

describe('the read marks of a life being read', () => {
  it('start empty, so nothing but the open event shows as read', () => {
    const jar = cookieJar();
    expect(readStateOf(A, A, readMarks(jar.get()))).toBe('current');
    expect(readStateOf(B, A, readMarks(jar.get()))).toBe('unread');
    expect(readCount([{ id: A }, { id: B }], A, readMarks(jar.get()))).toBe(1);
  });

  it('update as events are opened: the one left behind becomes read', () => {
    const jar = cookieJar();
    const steps = [{ id: A }, { id: B }, { id: C }];
    open(jar, A, 1);
    expect(readStateOf(A, B, readMarks(jar.get()))).toBe('read');
    open(jar, B, 2);
    const marks = readMarks(jar.get());
    expect(readStateOf(A, B, marks)).toBe('read');
    expect(readStateOf(B, B, marks)).toBe('current');
    expect(readStateOf(C, B, marks)).toBe('unread');
    expect(readCount(steps, B, marks)).toBe(2);
  });

  it('keep a place per life, so “Continue reading” returns to the last event opened', () => {
    const jar = cookieJar();
    open(jar, A, 1);
    open(jar, C, 3);
    open(jar, B, 2);
    expect(decodeURIComponent(jar.get())).toContain(`"target":"${B}","position":2`);
    expect(decodeURIComponent(jar.get()).match(/"scope":"life"/g)).toHaveLength(1);
  });
});
