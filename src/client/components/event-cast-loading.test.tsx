// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Composition, ParticipantsPage } from '@/shared/model';

import { EventCast } from './event-cast';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const participants = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('@/client/api/public-api', () => ({ publicApi: { participants: participants.read } }));

const EVENT = '00000000-0000-4000-8000-0000000000e1';
const composition: Composition = {
  people: 2,
  groups: 0,
  roles: [
    { role: 'commander', roleLabel: 'Commander', count: 1 },
    { role: 'combatant', roleLabel: 'Combatant', count: 1 },
  ],
};
const initial: ParticipantsPage = { items: [], entities: [], total: 0, nextCursor: null };

let container: HTMLElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root.render(
      <EventCast
        place={{ release: 5, lifeId: null }}
        event={{ id: EVENT, title: 'Badr' }}
        mode="reading"
        exclude={null}
        weaveWith={null}
        life={null}
        composition={composition}
        initial={initial}
      />,
    );
  });
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  participants.read.mockReset();
});

describe('the cast while a page of it loads', () => {
  it('shows the spinner in place of the count, and the count again when the page arrives', async () => {
    let finish: (value: unknown) => void = () => undefined;
    participants.read.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    expect(container.querySelector('[role="status"]')).toBeNull();
    const chip = [...container.querySelectorAll('button')].find((button) =>
      button.textContent.startsWith('Commander'),
    );
    if (chip === undefined) {
      throw new Error('no chip');
    }
    act(() => {
      chip.click();
    });
    expect(container.querySelector('[role="status"]')?.textContent).toBe('Loading…');
    finish({ ok: true, data: { participants: initial } });
    await act(async () => {
      await Promise.resolve();
    });
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(container.textContent).toContain('Showing 0 of 0');
  });
});
