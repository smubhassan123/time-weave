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

function Probe(props: { eventId: string | null; saves: number }) {
  return <span>{JSON.stringify(useEventOrder(props.eventId, props.saves))}</span>;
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
    await render({ eventId: null, saves: 0 });
    expect(seen()).toBeNull();
    expect(api.eventOrder).not.toHaveBeenCalled();

    await render({ eventId: EVENT, saves: 0 });
    expect(api.eventOrder).toHaveBeenCalledExactlyOnceWith({ eventId: EVENT });
    expect(seen()).toEqual(OPENED);
  });

  it('asks again after each save, and not when nothing was saved', async () => {
    await render({ eventId: EVENT, saves: 0 });
    await render({ eventId: EVENT, saves: 0 });
    expect(api.eventOrder).toHaveBeenCalledOnce();

    api.eventOrder.mockResolvedValue({ ok: true, data: { status: 'draft' } });
    await render({ eventId: EVENT, saves: 1 });
    expect(api.eventOrder).toHaveBeenCalledTimes(2);
    expect(seen()).toEqual({ status: 'draft' });
  });

  it('says it could not read the order when the read fails', async () => {
    api.eventOrder.mockResolvedValue({
      ok: false,
      error: { code: 'internal', message: 'x', details: [] },
    });
    await render({ eventId: EVENT, saves: 0 });
    expect(seen()).toEqual({ status: 'error' });
  });
});
