/**
 * Runs once when the Next.js server starts, locally and on Vercel (ADR 0006): validates the
 * server environment and checks that the database answers. It does not run during `next build`.
 */
export async function register(): Promise<void> {
  if (
    process.env.NEXT_RUNTIME !== 'nodejs' ||
    process.env.NEXT_PHASE === 'phase-production-build'
  ) {
    return;
  }
  const { ensureDatabaseReady } = await import('@/server/startup/database-ready');
  await ensureDatabaseReady();
}
