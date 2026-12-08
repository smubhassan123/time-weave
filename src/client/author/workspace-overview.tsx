'use client';

import Link from 'next/link';
import { useEffect } from 'react';

import { plural } from '@/shared/helpers';
import type { Overview } from '@/shared/model';
import { strings } from '@/shared/strings';

import { AttentionList } from './attention-list';
import { useAuthorCheck } from './author-check';
import { authorRoutes } from './author-routes';
import { ChangesList } from './changes-list';
import { ImportPanel } from './import-panel';
import styles from './overview.module.css';
import { PublishPanel } from './publish-panel';
import { ReleaseList } from './release-list';

const text = strings.author.workspace;

/** How many releases the overview's aside lists before it points at the history page. */
const ASIDE_RELEASES = 3;

/**
 * W13, the workspace screen: the counts, what needs attention, what changed, and publishing. It
 * reports its check to the header, and again each time the page is refreshed after a save.
 */
export function WorkspaceOverview({ overview }: { readonly overview: Overview }) {
  const { check, ready, drafts, attention, changes, releases } = overview;
  // The screen has the check already, so the header takes it instead of asking for another.
  const { report } = useAuthorCheck();
  useEffect(() => {
    report(check);
  }, [report, check]);
  const clashes = check.contradictions.length;
  const pending = check.pendingRuleIds.length;
  return (
    <div className={styles.layout}>
      <main className={styles.main}>
        <h1 className={styles.title}>{text.heading}</h1>
        <div className={styles.stats}>
          <div className={styles.stat}>
            <span className={styles.statNumber}>{ready}</span>
            <span className={styles.statLabel}>{text.stats.ready}</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statNumber}>{drafts}</span>
            <span className={styles.statLabel}>{plural(drafts, text.stats.drafts)}</span>
          </div>
          <div className={styles.statClash}>
            <span className={styles.statNumber}>{clashes}</span>
            <span className={styles.statLabel}>{plural(clashes, text.stats.clashes)}</span>
          </div>
          <div className={styles.statPending}>
            <span className={styles.statNumber}>{pending}</span>
            <span className={styles.statLabel}>{plural(pending, text.stats.pending)}</span>
          </div>
        </div>
        <ChangesList changes={changes} />
        <AttentionList items={attention} clashesUnknown={check.status === 'invalid'} />
        <ImportPanel />
      </main>
      <aside className={styles.aside}>
        <PublishPanel
          check={check}
          ready={ready}
          removed={changes.items.some((item) => item.what === 'removed')}
          live={changes.since}
        />
        <section aria-labelledby="releases-heading">
          <h2 id="releases-heading" className={styles.sectionTitle}>
            {text.releases.heading}
          </h2>
          <ReleaseList releases={releases.slice(0, ASIDE_RELEASES)} />
          {releases.length > ASIDE_RELEASES && (
            <p className={styles.note}>
              <Link href={authorRoutes.releases}>{text.releases.all}</Link>
            </p>
          )}
        </section>
      </aside>
    </div>
  );
}
