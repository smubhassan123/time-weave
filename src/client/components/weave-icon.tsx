/** The weave's two threads crossing, as the path of a 22 by 22 icon; the tab bar draws it inside its own icon. */
export function WeavePath() {
  return (
    <path d="M7 2 C 7 8, 10 10, 10 11 C 10 12, 7 14, 7 20 M15 2 C 15 8, 12 10, 12 11 C 12 12, 15 14, 15 20" />
  );
}

/** The weave icon on its own, in the colour of the text around it. */
export function WeaveIcon({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 22 22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <WeavePath />
    </svg>
  );
}
