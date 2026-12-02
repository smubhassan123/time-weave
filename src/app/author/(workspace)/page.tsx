import { strings } from '@/shared/strings';

import styles from '../author-page.module.css';

import { signOutAction } from './actions';

const text = strings.author.workspace;

/** A placeholder until the author shell arrives (M24). */
export default function WorkspacePage() {
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{text.heading}</h1>
      <p>{text.placeholder}</p>
      <form action={signOutAction}>
        <button type="submit" className={styles.button}>
          {text.signOut}
        </button>
      </form>
    </main>
  );
}
