import 'server-only';

/**
 * Writes one operational metric as one JSON line on standard output (plan 13.3; ADR 0001: the
 * metrics are aggregate and server-side, with no analytics and no third-party script). Vercel
 * keeps standard output in the runtime logs, where a line is found by its `metric` field.
 * Fields are numbers, text and flags only, and never an address, a name or an id of a reader.
 */
export type MetricFields = Readonly<Record<string, string | number | boolean>>;

export function logMetric(name: string, fields: MetricFields): void {
  process.stdout.write(`${JSON.stringify({ metric: name, ...fields })}\n`);
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/giu;

/**
 * A path as a route name, so a line says which route it was and not which record: ids become
 * `:id` and release numbers `:n` (`/api/r/42/events/0f1e…` is `/api/r/:n/events/:id`).
 */
export function routeName(pathname: string): string {
  return pathname.replace(UUID, ':id').replace(/\/\d+(?=\/|$)/gu, '/:n');
}
