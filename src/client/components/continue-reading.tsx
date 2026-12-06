'use client';

import Link from 'next/link';
import { useMemo, useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';

import { resolveContinue } from '@/client/reader/continue-reading';
import type { ContinueTarget } from '@/client/reader/continue-reading';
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
 * The line of the link: the life or path, "x of N", and the event. Each part that has text is
 * followed by one separator unless it is the last, so a line that wraps never starts with one and
 * an empty part leaves no extra one.
 */
export function ContinueLine({ target }: { target: ContinueTarget }) {
  const parts = [
    {
      className: styles.position,
      text: fillTemplate(strings.home.continueReading.position, {
        position: target.position,
        total: target.total,
      }),
    },
    { className: styles.title, text: target.title },
  ].filter((part) => part.text !== '');
  const separator = (last: boolean) =>
    last ? null : (
      <span className={styles.separator} aria-hidden="true">
        {'\u00a0·'}
      </span>
    );
  return (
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
        {separator(parts.length === 0)}
      </span>
      {parts.map((part, index) => (
        <span key={part.className} className={part.className}>
          {part.text}
          {separator(index === parts.length - 1)}
        </span>
      ))}
    </span>
  );
}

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
        <ContinueLine target={target} />
      </span>
      <span className={styles.bar} aria-hidden="true" />
      <span className={styles.action}>{strings.home.continueReading.action} ›</span>
    </Link>
  );
}
