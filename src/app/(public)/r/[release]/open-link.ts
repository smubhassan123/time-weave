import { notFound, permanentRedirect, redirect } from 'next/navigation';

import { requireAuthorPage } from '@/server/auth';
import { releaseDeps } from '@/server/public/deps';
import { noticeOf, resolveLink } from '@/server/public/links';
import type { LinkRef } from '@/server/public/links';
import type { LinkedType } from '@/server/repo/public-links';
import { assertNever } from '@/shared/helpers';
import { PREVIEW_RELEASE, releaseParamSchema } from '@/shared/model';
import type { LinkNotice } from '@/shared/model';

import { addressOf } from './link-address';
import type { Query } from './link-address';

/** One id for each ref, in the order of the refs. */
type Ids<R extends readonly LinkRef[]> = { -readonly [I in keyof R]: string };

export interface OpenLinkInput<R extends readonly LinkRef[]> {
  /** The `{release}` path segment, as the request wrote it. */
  readonly release: string;
  /** The request's query, which the redirects keep (`address` may change what it names). */
  readonly query: Query;
  /** The items the address names, by id or slug. */
  readonly refs: R;
  /** This page's address for a release and the ids of its refs: the pathname and its query. */
  readonly address: (release: number, ids: Ids<R>) => { pathname: string; query: Query };
}

export type OpenedLink<R extends readonly LinkRef[]> =
  | {
      readonly kind: 'open';
      readonly release: number;
      readonly ids: Ids<R>;
      readonly notice: LinkNotice | null;
    }
  | { readonly kind: 'archived'; readonly type: LinkedType; readonly title: string };

/**
 * The first thing every `/r/{release}/…` page does (plan 9.1, 9.6, 7.7): find out where its
 * address really leads. An edition that is not published (any more) redirects to the same
 * address in the latest edition, a slug redirects for good to the id, and an item merged into
 * another redirects to that one; the redirects that change what the reader sees carry a notice
 * for the page to show. It answers with the release and the ids to read, an item that was
 * retired with nothing to take its place (a page for the page to draw), or a 404.
 */
export async function openLink<const R extends readonly LinkRef[]>(
  input: OpenLinkInput<R>,
): Promise<OpenedLink<R>> {
  const release = releaseParamSchema.safeParse(input.release);
  if (!release.success) {
    notFound();
  }
  if (release.data === PREVIEW_RELEASE) {
    // The preview is the author's alone: a page sends anyone else to sign in.
    await requireAuthorPage();
  }
  const deps = await releaseDeps(release.data);
  const resolved = await resolveLink(deps, { release: release.data, refs: input.refs });
  switch (resolved.kind) {
    case 'unknown':
      return notFound();
    case 'retired':
      return redirect(
        addressOf(input.address(resolved.current, input.refs.map(({ ref }) => ref) as Ids<R>), {
          edition: true,
        }),
      );
    case 'redirect': {
      const to = addressOf(
        input.address(resolved.release, resolved.ids as Ids<R>),
        resolved.moved === null ? {} : { moved: resolved.moved },
      );
      return resolved.moved === null ? permanentRedirect(to) : redirect(to);
    }
    case 'archived':
      return { kind: 'archived', type: resolved.type, title: resolved.title };
    case 'open':
      return {
        kind: 'open',
        release: resolved.release.number,
        ids: resolved.ids as Ids<R>,
        notice: await noticeOf(deps, resolved.release, input.query),
      };
    default:
      return assertNever(resolved);
  }
}
