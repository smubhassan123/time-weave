import type { ReactNode } from 'react';

import styles from './toolbar-share.module.css';

/**
 * Where a weave's toolbar puts its Share button, drawn the same on the weave and on weave v2. A
 * toolbar that draws it differently on some screens (weave v2's phone) names it with `className`.
 */
export function ToolbarShare({
  className,
  children,
}: {
  readonly className: string | undefined;
  readonly children: ReactNode;
}) {
  return <div className={[styles.share, className].filter(Boolean).join(' ')}>{children}</div>;
}
