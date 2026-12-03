import { authorRoute } from '@/server/http';

/** Whether the caller is the signed-in author: 200 for them, 401 or 403 for everyone else. */
export const GET = authorRoute({}, () => Promise.resolve({ author: true as const }));
