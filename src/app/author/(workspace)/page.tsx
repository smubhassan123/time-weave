import Link from 'next/link';

import { authorRoutes } from '@/client/author/author-routes';
import { requireAuthorPage } from '@/server/auth';
import { strings } from '@/shared/strings';

import styles from './workspace-pages.module.css';

const text = strings.author.workspace;

/** The overview stays a placeholder until the workspace screen (W13, M29). */
export default async function WorkspacePage() {
  await requireAuthorPage();
  return (
    <main className={styles.main}>
      <h1 className={styles.title}>{text.heading}</h1>
      <p>{text.placeholder}</p>
      <p>
        <Link href={authorRoutes.entities}>{text.toEntities}</Link>
      </p>
    </main>
  );
}
