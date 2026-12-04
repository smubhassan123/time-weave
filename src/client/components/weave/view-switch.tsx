import Link from 'next/link';

import { strings } from '@/shared/strings';

import styles from './view-switch.module.css';

const text = strings.weave.list;

/**
 * "Weave | List" (W10, M12): the same lives and filters as a canvas or as a table. The page
 * showing now is not a link.
 */
export function ViewSwitch({
  current,
  weaveHref,
  listHref,
}: {
  readonly current: 'weave' | 'list';
  readonly weaveHref: string;
  readonly listHref: string;
}) {
  return (
    <div className={styles.switch} role="group" aria-label={text.switchLabel}>
      {(
        [
          ['weave', weaveHref],
          ['list', listHref],
        ] as const
      ).map(([view, href]) =>
        view === current ? (
          <span key={view} aria-current="page">
            {text[view]}
          </span>
        ) : (
          <Link key={view} href={href}>
            {text[view]}
          </Link>
        ),
      )}
    </div>
  );
}
