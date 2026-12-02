import { getHealth } from '@/server/health/health';

// Always computed per request: a prerendered health check would report the build, not the app.
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  const { body, httpStatus, headers } = await getHealth();
  return Response.json(body, { status: httpStatus, headers });
}
