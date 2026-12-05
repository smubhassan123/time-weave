import { useId } from 'react';

import styles from './info-page.module.css';
import { PageHead } from './page-head';

/** The words of a static page: a title, an introduction, and sections of paragraphs and lists. */
export interface InfoPageText {
  readonly title: string;
  readonly intro: string;
  readonly sections: readonly {
    readonly heading: string;
    /** A paragraph, or a list when it is an array. */
    readonly blocks: readonly (string | readonly string[])[];
  }[];
}

function InfoSection({ heading, blocks }: InfoPageText['sections'][number]) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={styles.section}>
      <h2 id={id} className={styles.sectionHeading}>
        {heading}
      </h2>
      {blocks.map((block) =>
        typeof block === 'string' ? (
          <p key={block}>{block}</p>
        ) : (
          <ul key={block.join('|')}>
            {block.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ),
      )}
    </section>
  );
}

/** A page of plain reading text in the public shell: "How dates work", "Sources and method", "Privacy". */
export function InfoPage({ page }: { page: InfoPageText }) {
  return (
    <article className={styles.page}>
      <PageHead title={page.title} intro={page.intro} />
      {page.sections.map((section) => (
        <InfoSection key={section.heading} {...section} />
      ))}
    </article>
  );
}
