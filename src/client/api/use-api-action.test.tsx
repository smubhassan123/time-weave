// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ApiResult } from './api-fetch';
import { useApiAction } from './use-api-action';
import type { ApiState } from './use-api-action';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  root = createRoot(container);
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
});

/** A call that finishes when the test says so. */
function controlledCall() {
  const pending: ((result: ApiResult<string>) => void)[] = [];
  const calls: string[][] = [];
  const call = (...args: string[]): Promise<ApiResult<string>> => {
    calls.push(args);
    return new Promise((resolve) => {
      pending.push(resolve);
    });
  };
  return { call, calls, finish: (result: ApiResult<string>) => pending.shift()?.(result) };
}

function mount(call: (...args: string[]) => Promise<ApiResult<string>>) {
  const seen: {
    state: ApiState<string>;
    run: (...args: string[]) => Promise<ApiResult<string>>;
  }[] = [];
  function Probe() {
    const [state, run] = useApiAction(call);
    seen.push({ state, run });
    return null;
  }
  act(() => {
    root.render(<Probe />);
  });
  return { latest: () => seen[seen.length - 1] };
}

describe('useApiAction', () => {
  it('starts idle', () => {
    const { call } = controlledCall();
    expect(mount(call).latest()?.state).toEqual({ status: 'idle' });
  });

  it('is pending while the call is in flight, then done with its result', async () => {
    const { call, calls, finish } = controlledCall();
    const probe = mount(call);
    let returned: Promise<ApiResult<string>> | undefined;
    act(() => {
      returned = probe.latest()?.run('a', 'b');
    });
    expect(calls).toEqual([['a', 'b']]);
    expect(probe.latest()?.state).toEqual({ status: 'pending' });

    const result: ApiResult<string> = { ok: true, data: 'saved' };
    await act(async () => {
      finish(result);
      await returned;
    });
    expect(probe.latest()?.state).toEqual({ status: 'done', result });
    await expect(returned).resolves.toBe(result);
  });

  it('keeps a failure as the state, for the caller to show', async () => {
    const { call, finish } = controlledCall();
    const probe = mount(call);
    const failure: ApiResult<string> = {
      ok: false,
      error: { code: 'bad_request', message: 'No.', details: [] },
    };
    await act(async () => {
      const returned = probe.latest()?.run();
      finish(failure);
      await returned;
    });
    expect(probe.latest()?.state).toEqual({ status: 'done', result: failure });
  });
});
