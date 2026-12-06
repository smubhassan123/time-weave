import Link from 'next/link';

import { plural } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import type { SurahSummary } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArabicText } from './arabic-text';
import styles from './surah-list.module.css';

const text = strings.passages.quran;

function SurahRow({ release, surah }: { release: number; surah: SurahSummary }) {
  const linked = surah.passageCount > 0;
  const row = (
    <>
      <span className={styles.number}>{surah.number}</span>
      <span className={styles.names}>
        <span className={styles.name}>{surah.nameEn}</span>
        <span className={styles.arabic}>
          <ArabicText>{surah.nameAr}</ArabicText>
        </span>
      </span>
      <span className={linked ? styles.count : [styles.count, styles.none].join(' ')}>
        {linked ? plural(surah.passageCount, text.verses) : text.none}
      </span>
    </>
  );
  return (
    <li className={styles.item}>
      {linked ? (
        <Link href={hrefs.surah(release, surah.number)} className={styles.row}>
          {row}
        </Link>
      ) : (
        <div className={styles.row}>{row}</div>
      )}
    </li>
  );
}

/**
 * All 114 surahs, in order, each with how many of its verses are tied to events. A surah the
 * release has no verse of is shown plainly, with nowhere to go.
 */
export function SurahList({
  release,
  surahs,
}: {
  release: number;
  surahs: readonly SurahSummary[];
}) {
  return (
    <ul className={styles.list} aria-label={text.listHeading}>
      {surahs.map((surah) => (
        <SurahRow key={surah.number} release={release} surah={surah} />
      ))}
    </ul>
  );
}
