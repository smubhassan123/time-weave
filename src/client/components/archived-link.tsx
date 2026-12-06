import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import { publicRoutes } from './public-routes';
import { StatusPage } from './status-page';

const text = strings.links.archived;

/**
 * The page for an old link to a life or event the author retired with nothing to take its place
 * (plan 7.7): a short notice and the way on, never a missing page.
 */
export function ArchivedLink({ title }: { title: string }) {
  return (
    <StatusPage
      title={fillTemplate(text.title, { title })}
      text={text.text}
      ways={[
        { label: text.home, href: publicRoutes.home },
        { label: text.lives, href: publicRoutes.lives },
      ]}
    />
  );
}
