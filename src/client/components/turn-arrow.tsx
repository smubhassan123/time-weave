import Link from 'next/link';

/**
 * One of the ‹ › buttons that turn the page of a life being read: a link to the neighbouring
 * event, or, at either end, a disabled button that a screen reader still names.
 */
export function TurnArrow({
  href,
  label,
  children,
  className,
}: {
  href: string | null;
  label: string;
  children: string;
  className: string | undefined;
}) {
  return href === null ? (
    <span className={className} aria-disabled="true">
      <span aria-hidden="true">{children}</span>
      <span className="visually-hidden">{label}</span>
    </span>
  ) : (
    <Link href={href} className={className} aria-label={label}>
      {children}
    </Link>
  );
}
