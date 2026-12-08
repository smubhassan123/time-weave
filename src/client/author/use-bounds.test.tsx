// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { BoundsResponse } from '@/shared/model';

import { useBounds } from './use-bounds';
import type { BoundsState } from './use-bounds';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const api = vi.hoisted(() => ({ bounds: vi.fn() }));
vi.mock('@/client/api/author-api', () => ({ authorApi: api }));

const EVENT = '00000000-0000-4000-8000-0000000000e1';
const PERSON = '00000000-0000-4000-8000-0000000000a1';
const OPENED: BoundsResponse = {
  status: 'available',
  dates: { ah: '1 AH', ce: '622 CE' },
  age: null,
};
const SAVED: BoundsResponse = {
  status: 'available',
  dates: { ah: '2 AH', ce: '623 CE' },
  age: null,
};

let container: HTMLElement;
let root: Root;

function Probe(props: {
  eventId: string | null;
  entityId: string | null;
  saved?: BoundsResponse | null;
}) {
  const state = useBounds(props.eventId, props.entityId, props.saved ?? null);
  return <span>{JSON.stringify(state)}</span>;
}

/** What the hook says, as the probe drew it. */
const seen = (): BoundsState | null => JSON.parse(container.textContent) as BoundsState | null;

const render = async (props: Parameters<typeof Probe>[0]) => {
  await act(async () => {
    root.render(<Probe {...props} />);
    await Promise.resolve();
  });
};

beforeEach(() => {
  api.bounds.mockReset();
  api.bounds.mockResolvedValue({ ok: true, data: OPENED });
  container = document.createElement('div');
  root = createRoot(container);
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
});

describe('useBounds', () => {
  it('asks once when the editor opens, and says nothing for an event that is not saved', async () => {
    await render({ eventId: null, entityId: null });
    expect(seen()).toBeNull();
    expect(api.bounds).not.toHaveBeenCalled();

    await render({ eventId: EVENT, entityId: PERSON });
    expect(api.bounds).toHaveBeenCalledExactlyOnceWith({ eventId: EVENT, entityId: PERSON });
    expect(seen()).toEqual(OPENED);
  });

  it('shows the bounds a save answered with, and does not ask again after it', async () => {
    await render({ eventId: EVENT, entityId: null });
    expect(seen()).toEqual(OPENED);

    await render({ eventId: EVENT, entityId: null, saved: SAVED });
    await render({ eventId: EVENT, entityId: null, saved: { status: 'draft' } });
    expect(seen()).toEqual({ status: 'draft' });
    expect(api.bounds).toHaveBeenCalledOnce();
  });

  it('says it could not read the bounds when the one read fails', async () => {
    api.bounds.mockResolvedValue({
      ok: false,
      error: { code: 'internal', message: 'x', details: [] },
    });
    await render({ eventId: EVENT, entityId: null });
    expect(seen()).toEqual({ status: 'error' });
  });
});
