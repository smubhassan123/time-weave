import { strings } from '@/shared/strings';

import { StatusPage } from './status-page';

/** The page for a link that leads nowhere (M61), in the public shell. */
export function NotFoundPage() {
  const text = strings.statusPages.notFound;
  return <StatusPage title={text.title} text={text.text} />;
}
