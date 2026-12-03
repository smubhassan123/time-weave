import type { Source } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './source-list.module.css';

function SourceItem({ source }: { source: Source }) {
  const text = [source.author, source.title, source.locator].filter((part) => part !== null);
  const label = text.join(', ');
  return (
    <li className={styles.source}>
      <span className={styles.sourceKind}>{strings.reading.sources.kinds[source.kind]}</span>
      <span className={styles.sourceText}>
        {source.url === null ? (
          label
        ) : (
          <a href={source.url} rel="noreferrer noopener" target="_blank">
            {label}
          </a>
        )}
        {source.note === null ? null : <span className={styles.sourceNote}>{source.note}</span>}
      </span>
    </li>
  );
}

/** The sources of an event or a life, each with its kind and, where it has one, a link. */
export function SourceList({ sources }: { sources: readonly Source[] }) {
  return (
    <ul className={styles.sources}>
      {sources.map((source) => (
        <SourceItem key={source.id} source={source} />
      ))}
    </ul>
  );
}
