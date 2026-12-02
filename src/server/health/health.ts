import 'server-only';

import { cacheHeaders } from '@/server/helpers/cache-headers';
import { probeDatabase, type DatabaseProbe } from '@/server/repo/health-repository';

import { version } from '../../../package.json';

export interface HealthBody {
  status: 'ok' | 'degraded';
  version: string;
  commit?: string;
  db: DatabaseProbe;
}

export interface HealthResult {
  httpStatus: 200 | 503;
  headers: { 'Cache-Control': string };
  body: HealthBody;
}

export interface HealthDependencies {
  probe: () => Promise<DatabaseProbe>;
  commitSha: string | undefined;
}

const SHORT_SHA_LENGTH = 7;

function defaultDependencies(): HealthDependencies {
  return { probe: () => probeDatabase(), commitSha: process.env.VERCEL_GIT_COMMIT_SHA };
}

/**
 * The health report: app version, the Vercel commit if there is one, and a database round trip.
 * `degraded` (HTTP 503) when the database check fails or the environment is missing or invalid.
 * It never throws and carries no error details, so it cannot leak a key or a connection string.
 */
export async function getHealth(
  dependencies: HealthDependencies = defaultDependencies(),
): Promise<HealthResult> {
  let db: DatabaseProbe;
  try {
    db = await dependencies.probe();
  } catch {
    db = { ok: false, latencyMs: 0 };
  }

  const commit = dependencies.commitSha?.trim().slice(0, SHORT_SHA_LENGTH);
  const body: HealthBody = {
    status: db.ok ? 'ok' : 'degraded',
    version,
    ...(commit ? { commit } : {}),
    db,
  };
  return {
    httpStatus: db.ok ? 200 : 503,
    headers: cacheHeaders('noStore'),
    body,
  };
}
