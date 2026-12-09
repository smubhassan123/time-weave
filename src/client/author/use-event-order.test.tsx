// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EventOrderResponse } from '@/shared/model';

import { useEventOrder } from './use-event-order';
import type { EventOrderState } from './use-event-order';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const api = vi.hoisted(() => ({ eventOrder: vi.fn() }));
vi.mock('@/client/api/author-api', () => ({ authorApi: api }));

const EVENT = '00000000-0000-4000-8000-0000000000e1';
const OPENED: EventOrderResponse = { status: 'available', related: [] };

let container: HTMLElement;
let root: Root;

function Probe(props: { eventId: string | null; saved?: EventOrderResponse | null }) {
  return <span>{JSON.stringify(useEventOrder(props.eventId, props.saved))}</span>;
}

const seen = (): EventOrderState | null =>
  JSON.parse(container.textContent) as EventOrderState | null;

const render = async (props: Parameters<typeof Probe>[0]) => {
  await act(async () => {
    root.render(<Probe {...props} />);
    await Promise.resolve();
  });
};

beforeEach(() => {
  api.eventOrder.mockReset();
  api.eventOrder.mockResolvedValue({ ok: true, data: OPENED });
  container = document.createElement('div');
  root = createRoot(container);
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
});

describe('useEventOrder', () => {
  it('asks when the editor opens, and says nothing for an event that is not saved', async () => {
    await render({ eventId: null });
    expect(seen()).toBeNull();
    expect(api.eventOrder).not.toHaveBeenCalled();

    await render({ eventId: EVENT });
    expect(api.eventOrder).toHaveBeenCalledExactlyOnceWith({ eventId: EVENT });
    expect(seen()).toEqual(OPENED);
  });

  it('shows the order the latest save answered with, and does not ask again for it', async () => {
    await render({ eventId: EVENT });
    expect(api.eventOrder).toHaveBeenCalledOnce();

    await render({ eventId: EVENT, saved: { status: 'draft' } });
    expect(seen()).toEqual({ status: 'draft' });
    await render({ eventId: EVENT, saved: { status: 'unavailable', reason: 'validation' } });
    expect(seen()).toEqual({ status: 'unavailable', reason: 'validation' });
    expect(api.eventOrder).toHaveBeenCalledOnce();
  });

  it('does not ask for an event whose first save already answered', async () => {
    await render({ eventId: EVENT, saved: OPENED });
    expect(api.eventOrder).not.toHaveBeenCalled();
    expect(seen()).toEqual(OPENED);
  });

  it('says it could not read the order when the read fails', async () => {
    api.eventOrder.mockResolvedValue({
      ok: false,
      error: { code: 'internal', message: 'x', details: [] },
    });
    await render({ eventId: EVENT });
    expect(seen()).toEqual({ status: 'error' });
  });
});
