import Link from 'next/link';

import { hrefs } from '@/shared/model';
import type { PassageView } from '@/shared/model';

import { ArabicText } from './arabic-text';
import { IsolatedText } from './isolated-text';
import styles from './passage-card.module.css';
import { PassageWhen } from './passage-when';

/** The Arabic of a passage: in the Arabic typeface, right to left, isolated from the text around it. */
export function PassageArabic({ children }: { children: string }) {
  return (
    <p className={styles.arabic} dir="rtl">
      <ArabicText>{children}</ArabicText>
    </p>
  );
}

/** How a Quran verse is read aloud, in Latin letters. */
export function PassageTransliteration({ children }: { children: string }) {
  return (
    <p className={styles.transliteration}>
      <IsolatedText>{children}</IsolatedText>
    </p>
  );
}

/** The meaning of a passage, in the author's own words. */
export function PassageTranslation({ children }: { children: string }) {
  return (
    <p className={styles.translation}>
      <IsolatedText>{children}</IsolatedText>
    </p>
  );
}

/** What the page of a surah or a collection lists a passage as: its reference, its text, and when. */
function PassageCard({ release, passage }: { release: number; passage: PassageView }) {
  return (
    <li className={styles.card}>
      <h2 className={styles.reference}>
        <Link href={hrefs.passage(release, passage.id)}>
          <IsolatedText>{passage.referenceText}</IsolatedText>
        </Link>
      </h2>
      <PassageArabic>{passage.arabic}</PassageArabic>
      <PassageTranslation>{passage.translation}</PassageTranslation>
      <PassageWhen release={release} passage={passage} />
    </li>
  );
}

/** The passages of a surah or a collection, in the order the page was given them. */
export function PassageList({
  release,
  passages,
}: {
  release: number;
  passages: readonly PassageView[];
}) {
  return (
    <ul className={styles.list}>
      {passages.map((passage) => (
        <PassageCard key={passage.id} release={release} passage={passage} />
      ))}
    </ul>
  );
}
