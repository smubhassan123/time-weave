'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { strings } from '@/shared/strings';

import styles from './person-about.module.css';
import { RichText } from './rich-text';

const text = strings.person.about;

/** How many lines of the About show before "Read in full". */
export const ABOUT_LINES = 4;

/**
 * What the author wrote about the person (appearance, character, what they were known for), under
 * the summary: the first four lines, then "Read in full" for the rest, and "Show less" to fold
 * it again. Before the page runs (and without script) all of it shows, so no text is ever hidden
 * from a reader who cannot press the button. An About of four lines or fewer has no button.
 */
export function PersonAbout({ html }: { readonly html: string }) {
  const body = useRef<HTMLDivElement>(null);
  const id = useId();
  // How tall four lines are, once the About is found to be longer than that.
  const [limit, setLimit] = useState<number | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const measure = () => {
      const rich = body.current?.firstElementChild;
      if (body.current === null || rich === null || rich === undefined) {
        return;
      }
      const line = Number.parseFloat(getComputedStyle(rich).lineHeight);
      const height = line * ABOUT_LINES;
      setLimit(Number.isFinite(height) && body.current.scrollHeight > height + 1 ? height : null);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, [html]);

  const folded = limit !== null && !open;
  return (
    <section className={styles.about} aria-labelledby="about-heading">
      <h2 id="about-heading" className={styles.title}>
        {text.heading}
      </h2>
      <div
        id={id}
        ref={body}
        className={folded ? styles.folded : undefined}
        style={folded ? { maxHeight: limit } : undefined}
      >
        <RichText html={html} />
      </div>
      {limit === null ? null : (
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            setOpen(!open);
          }}
        >
          {open ? text.showLess : text.readInFull}
        </button>
      )}
    </section>
  );
}
