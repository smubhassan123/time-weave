import Link from 'next/link';

import { plural } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import type { HadithIndexResponse } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArabicText } from './arabic-text';
import { IsolatedText } from './isolated-text';
import styles from './surah-list.module.css';

const text = strings.passages.hadith;

/**
 * The hadith collections the release has a passage of, each with how many and a link to its page.
 * Drawn like the list of surahs, since both are an index of passages with counts.
 */
export function HadithCollectionList({
  release,
  collections,
}: {
  release: number;
  collections: HadithIndexResponse['collections'];
}) {
  return (
    <ul className={styles.list} aria-label={text.listHeading}>
      {collections.map((collection) => (
        <li key={collection.key} className={styles.item}>
          <Link href={hrefs.hadithCollection(release, collection.key)} className={styles.row}>
            <span className={styles.names}>
              <span className={styles.name}>
                <IsolatedText>{collection.nameEn}</IsolatedText>
              </span>
              {collection.nameAr === null ? null : (
                <span className={styles.arabic}>
                  <ArabicText>{collection.nameAr}</ArabicText>
                </span>
              )}
            </span>
            <span className={styles.count}>{plural(collection.passageCount, text.count)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
