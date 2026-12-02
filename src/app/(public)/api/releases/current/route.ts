import { publicRoute } from '@/server/http';
import { getCurrentReleaseNumber } from '@/server/public/release';

/** `GET /api/releases/current`: the number of the live release (plan 9.1). */
export const GET = publicRoute({ cache: 'currentRelease' }, () => getCurrentReleaseNumber());
