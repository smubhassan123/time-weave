import { fillTemplate } from '@/shared/helpers';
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
        {source.citationLocator === null ? null : (
          <span className={styles.sourceNote}>
            <IsolatedText>
              {fillTemplate(strings.reading.sources.citedAt, { locator: source.citationLocator })}
            </IsolatedText>
          </span>
        )}
        {source.pdfHref === null ? null : (
          <a className={styles.sourceNote} href={source.pdfHref} rel="noreferrer noopener">
            {strings.reading.sources.pdf}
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
 * The sources a date rests on, in one line under the date, each leading to its entry in the list
 * of the page.
 */
export function DateSources({ sources }: { sources: readonly Source[] }) {
  if (sources.length === 0) {
    return null;
  }
  return (
    <p className={styles.dateSources}>
      <span>{strings.reading.sources.date}</span>{' '}
      {sources.map((source, index) => (
        <span key={source.id}>
          {index === 0 ? '' : ' · '}
          <a href={`#${hrefs.sourceAnchor(source.id)}`}>
            <IsolatedText>
              {source.citationLocator === null
                ? source.title
                : `${source.title}, ${source.citationLocator}`}
            </IsolatedText>
          </a>
        </span>
      ))}
    </p>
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
