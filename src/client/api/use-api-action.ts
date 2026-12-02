'use client';

import { useCallback, useState } from 'react';

import type { ApiResult } from './api-fetch';

/** Where a call is: not started, in flight, or finished with its result. */
export type ApiState<T> =
  | { readonly status: 'idle' }
  | { readonly status: 'pending' }
  | { readonly status: 'done'; readonly result: ApiResult<T> };

/**
 * The one hook that tracks a call from a component: `const [state, run] = useApiAction(call)`.
 * `run(...args)` starts it, `state` says whether it is pending or what it returned, and `run`
 * also returns the result so the caller can act on it at once. `call` must keep the same
 * identity between renders (pass a function of `authorApi`, not an inline one).
 */
export function useApiAction<Args extends unknown[], T>(
  call: (...args: Args) => Promise<ApiResult<T>>,
) {
  const [state, setState] = useState<ApiState<T>>({ status: 'idle' });
  const run = useCallback(
    async (...args: Args): Promise<ApiResult<T>> => {
      setState({ status: 'pending' });
      const result = await call(...args);
      setState({ status: 'done', result });
      return result;
    },
    [call],
  );
  return [state, run] as const;
}
