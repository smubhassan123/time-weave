'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useTransition } from 'react';

import { onWorkspaceChange } from '@/client/api/workspace-channel';
import { authorRoutes } from '@/client/author/author-routes';
import { CheckCard } from '@/client/author/check-card';
import { fillTemplate } from '@/shared/helpers';
import type { CheckResponse } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './preview-bar.module.css';

const text = strings.preview;

/** The time of day of an audit timestamp (ISO 8601, UTC): `14:52:03`. */
const timeOf = (iso: string): string => iso.slice(11, 19);

/**
 * What the preview does with the choice of drafts: keep it where the server will read it (the
 * action of `setIncludeDrafts`, passed in because client code cannot import the server) and
 * draw the page again, which is what shows it.
 */
function useIncludeDrafts(setIncludeDrafts: (include: boolean) => Promise<void>) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const choose = (include: boolean) => {
    start(async () => {
      await setIncludeDrafts(include);
      router.refresh();
    });
  };
  return [pending, choose] as const;
}

/**
 * The bar above every page of the author's preview (M70): what the page is, whether drafts are
 * in it, when it was made, and the way back to editing. The preview draws itself again whenever
 * another page of this browser announces a save.
 */
export function PreviewBar({
  includeDrafts,
  updatedAt,
  setIncludeDrafts,
}: {
  readonly includeDrafts: boolean;
  readonly updatedAt: string;
  readonly setIncludeDrafts: (include: boolean) => Promise<void>;
}) {
  const router = useRouter();
  const [pending, choose] = useIncludeDrafts(setIncludeDrafts);
  useEffect(
    () =>
      onWorkspaceChange(() => {
        router.refresh();
      }),
    [router],
  );
  return (
    <div className={styles.bar} role="region" aria-label={text.label}>
      <span className={styles.label}>{text.label}</span>
      <label className={styles.drafts}>
        <input
          type="checkbox"
          role="switch"
          checked={includeDrafts}
          disabled={pending}
          onChange={(event) => {
            choose(event.currentTarget.checked);
          }}
        />
        {text.includeDrafts}
      </label>
      <span className={styles.updated}>
        {fillTemplate(text.updated, { time: timeOf(updatedAt) })}
      </span>
      <Link href={authorRoutes.overview} className={styles.back}>
        {text.back}
      </Link>
    </div>
  );
}

/**
 * What stands in place of the page while the workspace has problems it cannot be drawn with:
 * the problems, as the editors list them, and, while drafts are in, the way to preview the ready
 * items only.
 */
export function PreviewBlocked({
  check,
  includeDrafts,
  setIncludeDrafts,
}: {
  readonly check: CheckResponse;
  readonly includeDrafts: boolean;
  readonly setIncludeDrafts: (include: boolean) => Promise<void>;
}) {
  const [pending, choose] = useIncludeDrafts(setIncludeDrafts);
  return (
    <section className={styles.blocked}>
      <h1>{text.blocked.heading}</h1>
      <p>{text.blocked.text}</p>
      <CheckCard check={check} />
      {includeDrafts ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            choose(false);
          }}
        >
          {text.blocked.readyOnly}
        </button>
      ) : null}
    </section>
  );
}
