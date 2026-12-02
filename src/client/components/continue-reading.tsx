'use client';

import Link from 'next/link';
import { useMemo, useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';

import { resolveContinue } from '@/client/reader/continue-reading';
import { readReaderCookie } from '@/client/reader/reader-cookie';
import { fillTemplate } from '@/shared/helpers';
import type { ContinueIndex } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './continue-reading.module.css';
import { EntityName } from './entity-name';
import { Honorific } from './honorific';

const noSubscription = () => () => undefined;
const browserCookies = () => document.cookie;
const serverCookies = () => '';

/**
 * "Continue reading": a link back to where the reader stopped. It reads the reader cookie in
 * the browser only and fetches nothing, so the server HTML, the same for everyone, has nothing
 * here; with no saved place that can be found in this release, it stays that way.
 */
export function ContinueReading({ index, release }: { index: ContinueIndex; release: number }) {
  const cookies = useSyncExternalStore(noSubscription, browserCookies, serverCookies);
  const target = useMemo(
    () => resolveContinue(readReaderCookie(cookies).progress, index, release),
    [cookies, index, release],
  );
  if (target === null) {
    return null;
  }
  const { position, total } = target;
  return (
    <Link
      href={target.href}
      className={styles.link}
      style={
        {
          '--done': `${String(Math.round((position / Math.max(total, 1)) * 100))}%`,
        } as CSSProperties
      }
    >
      <span className={styles.text}>
        <span className={styles.label}>{strings.home.continueReading.label}</span>
        <span className={styles.line}>
          <span className={styles.name}>
            {target.scope === 'life' ? (
              <>
                <EntityName
                  transliteration={target.name}
                  {...(target.arabic === undefined ? {} : { arabic: target.arabic })}
                />
                {target.honorific === undefined ? null : (
                  <>
                    {' '}
                    <Honorific forms={target.honorific} />
                  </>
                )}
              </>
            ) : (
              target.name
            )}
          </span>
          <span className={styles.position}>
            {fillTemplate(strings.home.continueReading.position, { position, total })}
          </span>
          <span className={styles.title}>{target.title}</span>
        </span>
      </span>
      <span className={styles.bar} aria-hidden="true" />
      <span className={styles.action}>{strings.home.continueReading.action} ›</span>
    </Link>
  );
}
