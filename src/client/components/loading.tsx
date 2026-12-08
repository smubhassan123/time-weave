import { strings } from '@/shared/strings';

import styles from './loading.module.css';
import { ReadingLayout } from './reading-layout';

/**
 * The one loading mark: a ring that turns (still, for readers who ask for less motion), with its
 * words for a screen reader. It is as tall as the text around it, so a line that shows it does
 * not change height when what it waits for arrives.
 */
export function Spinner({ label = strings.loading }: { readonly label?: string }) {
  return (
    <span className={styles.spinner} role="status" aria-live="polite">
      <span className={styles.mark} aria-hidden="true" />
      <span className="visually-hidden">{label}</span>
    </span>
  );
}

/**
 * The place a part of a page will fill, with the spinner at its centre. `fill` is for the content
 * of a whole page: it is as tall as most of the window, so the footer stays below where the
 * content ends and the page does not jump when the content arrives.
 */
export function LoadingArea({
  label,
  fill = false,
}: {
  readonly label?: string;
  readonly fill?: boolean;
}) {
  return (
    <div className={[styles.area, fill ? styles.fill : ''].join(' ')}>
      <Spinner {...(label === undefined ? {} : { label })} />
    </div>
  );
}

/** A page of the public shell that is waiting for its data (the `loading.tsx` of most routes). */
export function LoadingPage() {
  return <LoadingArea fill />;
}

/**
 * A life or a reading path being read, waiting for its data: the reading page's own grid, with
 * the bar's height kept at the top and the spinner where the article will be.
 */
export function LoadingReading() {
  return (
    <ReadingLayout>
      <div className={styles.bar} />
      <div className={styles.article}>
        <LoadingArea fill />
      </div>
    </ReadingLayout>
  );
}

/** The weave, waiting for its data: as tall as the window, as the weave is. */
export function LoadingWeave() {
  return (
    <div className={styles.weave}>
      <Spinner />
    </div>
  );
}
