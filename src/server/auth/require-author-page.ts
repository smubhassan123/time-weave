import 'server-only';

import { redirect } from 'next/navigation';

import { AppError } from '@/server/http/errors';

import { requireAuthor } from './require-author';
import type { Author } from './require-author';

/**
 * The author check for pages (ADR 0004): `requireAuthor`, with the page's answer to a refusal,
 * which is to send the visitor to the sign-in page. Any other failure is thrown as it is.
 */
export async function requireAuthorPage(): Promise<Author> {
  try {
    return await requireAuthor();
  } catch (error) {
    if (
      error instanceof AppError &&
      (error.code === 'unauthorized' || error.code === 'forbidden')
    ) {
      redirect('/author/sign-in');
    }
    throw error;
  }
}
