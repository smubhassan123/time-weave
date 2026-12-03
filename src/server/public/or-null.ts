import 'server-only';

import { toAppError } from '@/server/http';

/** The answer, or `null` when the release, the life, or the event is not there (a 404). */
export async function orNull<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    if (toAppError(error).code === 'not_found') {
      return null;
    }
    throw error;
  }
}
