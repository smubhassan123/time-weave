import { signInErrorSchema } from '@/server/auth';
import { strings } from '@/shared/strings';

import styles from '../author-page.module.css';

import { signInAction } from './actions';

const text = strings.author.signIn;

/** The author's sign-in: a plain form that posts to a server action. There is no sign-up. */
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const error = signInErrorSchema.safeParse((await searchParams).error);
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{text.title}</h1>
      {error.success && (
        <p role="alert" className={styles.error}>
          {text.errors[error.data]}
        </p>
      )}
      <form action={signInAction} className={styles.form}>
        <label className={styles.field}>
          {text.email}
          <input type="email" name="email" autoComplete="username" required />
        </label>
        <label className={styles.field}>
          {text.password}
          <input type="password" name="password" autoComplete="current-password" required />
        </label>
        <button type="submit" className={styles.button}>
          {text.submit}
        </button>
      </form>
    </main>
  );
}
