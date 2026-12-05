import { hrefs } from '@/shared/model';
import type { Source } from '@/shared/model';
import { strings } from '@/shared/strings';

import { IsolatedText } from './isolated-text';
import styles from './source-list.module.css';

function SourceItem({ source, anchored }: { source: Source; anchored: boolean }) {
  const text = [source.author, source.title, source.locator].filter((part) => part !== null);
  const label = text.join(', ');
  return (
    <li id={anchored ? hrefs.sourceAnchor(source.id) : undefined} className={styles.source}>
      <span className={styles.sourceKind}>{strings.reading.sources.kinds[source.kind]}</span>
      <span className={styles.sourceText}>
        {source.url === null ? (
          <IsolatedText>{label}</IsolatedText>
        ) : (
          <a href={source.url} rel="noreferrer noopener" target="_blank">
            <IsolatedText>{label}</IsolatedText>
          </a>
        )}
        {source.note === null ? null : (
          <span className={styles.sourceNote}>
            <IsolatedText>{source.note}</IsolatedText>
          </span>
        )}
      </span>
    </li>
  );
}

/**
 * The sources of an event or a life, each with its kind and, where it has one, a link. A source
 * is the target of the citations in the text beside it (`hrefs.sourceAnchor`). An id is the
 * page's only, so a page that lists a source twice names the ids `notAnchored` in the later list.
 */
export function SourceList({
  sources,
  notAnchored = new Set(),
}: {
  sources: readonly Source[];
  notAnchored?: ReadonlySet<string>;
}) {
  return (
    <ul className={styles.sources}>
      {sources.map((source) => (
        <SourceItem key={source.id} source={source} anchored={!notAnchored.has(source.id)} />
      ))}
    </ul>
  );
}
