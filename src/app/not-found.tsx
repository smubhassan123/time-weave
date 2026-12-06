import { NotFoundPage } from '@/client/components/not-found-page';

import PublicLayout from './(public)/layout';

/**
 * Every link that leads nowhere, an address no route matches and a page that calls `notFound()`
 * alike. Next.js renders this in place of the whole route tree, so the page brings the public
 * shell (header, footer) with it.
 */
export default function NotFound() {
  return (
    <PublicLayout>
      <NotFoundPage />
    </PublicLayout>
  );
}
