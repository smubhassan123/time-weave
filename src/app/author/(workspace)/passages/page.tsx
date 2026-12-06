import Link from 'next/link';

import { newPassageRoute, passageRoute } from '@/client/author/author-routes';
import { ArabicText } from '@/client/components/arabic-text';
import { requireAuthorPage } from '@/server/auth';
import { listAuthorPassages } from '@/server/author';
import { passageLabel } from '@/shared/authoring';
import { fillTemplate } from '@/shared/helpers';
import type { PassageOption } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from '../workspace-pages.module.css';

const text = strings.author.passage;

/** Where a passage belongs: the events it is linked to, or the phase it is placed in. */
function placementOf(passage: PassageOption): string {
  if (passage.links.length > 0) {
    const count = passage.links.length;
    return fillTemplate(
      count === 1 ? text.list.placement.events.one : text.list.placement.events.other,
      { count },
    );
  }
  return passage.eraKey === null
    ? text.list.placement.none
    : fillTemplate(text.list.placement.era, { era: text.eras[passage.eraKey] });
}

/** The passages of the workspace: each opens its editor. */
export default async function PassagesPage() {
  const { db } = await requireAuthorPage();
  const { passages, collections } = await listAuthorPassages(db);
  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <h1 className={styles.title}>{text.list.heading}</h1>
        <div className={styles.actions}>
          <Link href={newPassageRoute} className={styles.button}>
            {text.list.newPassage}
          </Link>
        </div>
      </header>
      <p className={styles.intro}>{text.list.intro}</p>
      {passages.length === 0 ? (
        <p>{text.list.empty}</p>
      ) : (
        <ul className={styles.list}>
          {passages.map((passage) => (
            <li key={passage.id} className={styles.row}>
              <Link href={passageRoute(passage.id)} className={styles.name}>
                {passageLabel(passage.reference, collections)}
                {' · '}
                <ArabicText>{passage.arabic}</ArabicText>
              </Link>
              <span className={styles.meta}>
                {placementOf(passage)}
                <span className={passage.readiness === 'ready' ? styles.badgeReady : styles.badge}>
                  {text.readiness[passage.readiness]}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
