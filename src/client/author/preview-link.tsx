import { strings } from '@/shared/strings';

/** The tab every "Preview" link opens, so the preview is reused and not opened again for each click. */
export const PREVIEW_TARGET = 'tw-preview';

/**
 * A link to the author's preview (M70) in its own tab. It is a plain anchor: a `Link` would
 * prefetch the preview, which reads the whole workspace, for a page the author may never open.
 */
export function PreviewLink({
  href,
  className,
}: {
  readonly href: string;
  readonly className?: string | undefined;
}) {
  return (
    <a href={href} target={PREVIEW_TARGET} className={className}>
      {strings.preview.link}
    </a>
  );
}
