import { useId } from 'react';

import styles from './info-page.module.css';
import { PageHead } from './page-head';
import { LegendItem } from './weave/weave-legend';
import type { SampleKey } from './weave/weave-legend';

/** The words of a static page: a title, an introduction, and sections of paragraphs and lists. */
export interface InfoPageText {
  readonly title: string;
  readonly intro: string;
  readonly sections: readonly {
    readonly heading: string;
    /** A paragraph, or a list when it is an array. */
    readonly blocks: readonly (string | readonly string[])[];
    /** Marks of the weave, each drawn beside its words, after the blocks. */
    readonly marks?: readonly {
      readonly samples: readonly SampleKey[];
      readonly name: string;
      readonly text: string;
    }[];
  }[];
}

function InfoSection({ heading, blocks, marks = [] }: InfoPageText['sections'][number]) {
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
      {marks.length === 0 ? null : (
        <ul className={styles.marks}>
          {marks.map((mark) => (
            <LegendItem key={mark.name} {...mark} />
          ))}
        </ul>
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
