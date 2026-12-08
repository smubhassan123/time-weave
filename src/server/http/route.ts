import 'server-only';

import type { z } from 'zod';

import { requireAuthor } from '@/server/auth/require-author';
import type { Author } from '@/server/auth/require-author';
import { CACHE_CONTROL, cacheHeaders } from '@/server/helpers/cache-headers';
import type { CachePolicy } from '@/server/helpers/cache-headers';
import { logMetric, routeName } from '@/server/helpers/log-metric';
import { createStageTimer } from '@/server/helpers/stage-timer';
import type { StageTimer } from '@/server/helpers/stage-timer';
import { PREVIEW_SEGMENT } from '@/shared/model';

import { AppError, errorResponse } from './errors';

type Schema = z.ZodType | undefined;

/** What a schema parses to, or `undefined` when the route has none. */
type Parsed<S extends Schema> = S extends z.ZodType ? z.output<S> : undefined;

export interface RouteOptions<P extends Schema, Q extends Schema, B extends Schema> {
  /** The dynamic path segments (`[id]`). */
  readonly params?: P;
  /** The search parameters, as an object of strings (a repeated key keeps its last value). */
  readonly query?: Q;
  /** The JSON body. */
  readonly body?: B;
  /** The success status. Defaults to 200. */
  readonly status?: number;
}

export interface RouteInput<P extends Schema, Q extends Schema, B extends Schema> {
  readonly params: Parsed<P>;
  readonly query: Parsed<Q>;
  readonly body: Parsed<B>;
  readonly request: Request;
}

export type AuthorRouteInput<P extends Schema, Q extends Schema, B extends Schema> = RouteInput<
  P,
  Q,
  B
> & {
  readonly author: Author;
  /** Times the stages of this request; the sign-in is in it already (`signIn`). */
  readonly timer: StageTimer;
};

/** A public route's options: it is cached by `cache` (plan 9.1). */
export interface PublicRouteOptions<
  P extends Schema,
  Q extends Schema,
  B extends Schema,
> extends RouteOptions<P, Q, B> {
  readonly cache: CachePolicy;
}

/** What Next.js calls: the request, and the route's path segments. */
export type RouteHandler = (
  request: Request,
  context: { params: Promise<Record<string, string | string[] | undefined>> },
) => Promise<Response>;

function parse<S extends Schema>(schema: S | undefined, value: unknown, where: string): Parsed<S> {
  if (schema === undefined) {
    return undefined as Parsed<S>;
  }
  const result = schema.safeParse(value);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: [where, ...issue.path.map(String)].join('.'),
      message: issue.message,
    }));
    throw new AppError('bad_request', `The request's ${where} is not valid.`, details);
  }
  return result.data as Parsed<S>;
}

async function readBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError('bad_request', 'The request body is not valid JSON.');
  }
}

/**
 * Checks access first (`access`), then parses the inputs, runs `run`, and answers with its
 * result as JSON. Every thrown error, including the access check's, becomes the one error
 * shape (`errorResponse`).
 */
function handle<P extends Schema, Q extends Schema, B extends Schema, Access extends object>(
  options: RouteOptions<P, Q, B>,
  cache: CachePolicy,
  access: () => Promise<Access>,
  run: (input: RouteInput<P, Q, B> & Access) => Promise<unknown>,
): RouteHandler {
  return async (request, context) => {
    try {
      const granted = await access();
      const params = parse(options.params, await context.params, 'params');
      const query = parse(
        options.query,
        Object.fromEntries(new URL(request.url).searchParams),
        'query',
      );
      const body = parse(
        options.body,
        options.body === undefined ? undefined : await readBody(request),
        'body',
      );
      const data = await run({ ...granted, params, query, body, request });
      // A file (`fileResponse`) sets its own headers; everything else is JSON.
      if (data instanceof Response) {
        return data;
      }
      return Response.json(data, { status: options.status ?? 200, headers: cacheHeaders(cache) });
    } catch (error) {
      return errorResponse(error);
    }
  };
}

/**
 * The route wrapper for an author route (AGENTS.md §3; ADR 0004). It checks the author before
 * anything else (401 with no session, 403 for anyone else), then parses the path, query, and
 * body with the given schemas and runs the handler, which gets a timer that already holds how long
 * the sign-in took (M74). The answer is never stored.
 *
 * ```ts
 * export const GET = authorRoute({ params: z.object({ id: idSchema }) },
 *   async ({ params, author }) => getOperation(author.db, params.id));
 * ```
 */
export function authorRoute<
  P extends Schema = undefined,
  Q extends Schema = undefined,
  B extends Schema = undefined,
>(
  options: RouteOptions<P, Q, B>,
  handler: (input: AuthorRouteInput<P, Q, B>) => Promise<unknown>,
): RouteHandler {
  return handle(
    options,
    'noStore',
    async () => {
      const timer = createStageTimer();
      const stopSignIn = timer.start('signIn');
      const author = await requireAuthor();
      stopSignIn();
      return { author, timer };
    },
    handler,
  );
}

/**
 * The route wrapper for a public read route. It never reads cookies or auth, so the answer can
 * be cached per release with `options.cache` (plan 9.1). It logs how long each answer took, as
 * one `public_read` metric line (route, status, milliseconds; plan 13.3). A request the CDN
 * answers from its cache never reaches it, so the lines are the reads the app itself served.
 *
 * The one release it does cache nothing of is the author's preview (M70): a route whose
 * `release` is `preview` answers `private, no-store`, whatever its `cache` option and whether it
 * answers with data, a file, or an error. The preview handler checks the author itself
 * (`previewRepos`), so only the answer's headers are decided here.
 */
export function publicRoute<
  P extends Schema = undefined,
  Q extends Schema = undefined,
  B extends Schema = undefined,
>(
  options: PublicRouteOptions<P, Q, B>,
  handler: (input: RouteInput<P, Q, B>) => Promise<unknown>,
): RouteHandler {
  const run = handle(options, options.cache, () => Promise.resolve({}), handler);
  return async (request, context) => {
    const started = performance.now();
    const response = await run(request, context);
    if ((await context.params).release === PREVIEW_SEGMENT) {
      response.headers.set('Cache-Control', CACHE_CONTROL.preview);
    }
    logMetric('public_read', {
      route: routeName(new URL(request.url).pathname),
      status: response.status,
      ms: Math.round(performance.now() - started),
    });
    return response;
  };
}
