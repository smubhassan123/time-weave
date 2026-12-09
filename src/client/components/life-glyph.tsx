import type { ReactNode } from 'react';

import { avatarKindOf } from '@/shared/conventions';
import type { AvatarKind } from '@/shared/conventions';
import type { EntityType } from '@/shared/model';

import styles from './life-glyph.module.css';

const TONES = 7;

/** The class of one of the seven thread pigments, the same for the same id every time. */
function toneOf(id: string): string {
  let sum = 0;
  for (const letter of id) {
    sum += letter.charCodeAt(0);
  }
  return styles[`tone${String((sum % TONES) + 1)}`] ?? '';
}

/** The eight-point star of the prophets: a square and a diamond over the same centre. */
function Star() {
  return (
    <>
      <path
        d="M15.3935 15.3935 H36.6065 V36.6065 H15.3935 Z"
        className={styles.line}
        strokeWidth="2.4"
      />
      <path d="M26 11 L41 26 L26 41 L11 26 Z" className={styles.line} strokeWidth="2.4" />
      <circle cx="26" cy="26" r="3.2" className={styles.dot} />
    </>
  );
}

/** What each kind of avatar draws on its plate. A prophet's plate is the night plate, always. */
const AVATARS: Record<AvatarKind, { readonly night: boolean; readonly shapes: ReactNode }> = {
  'the-prophet': {
    night: true,
    shapes: (
      <g className={styles.gilt}>
        <Star />
      </g>
    ),
  },
  prophet: {
    night: true,
    shapes: (
      <g className={styles.silver}>
        <Star />
      </g>
    ),
  },
  companion: {
    night: false,
    shapes: (
      <g className={styles.ground}>
        <path
          d="M26 11 L30 22 L41 26 L30 30 L26 41 L22 30 L11 26 L22 22 Z"
          className={styles.line}
          strokeWidth="2.4"
        />
      </g>
    ),
  },
  'companion-female': {
    night: false,
    shapes: (
      <g className={styles.ground}>
        {[0, 90, 180, 270].map((degrees) => (
          <ellipse
            key={degrees}
            cx="26"
            cy="17"
            rx="4.6"
            ry="8.5"
            transform={`rotate(${String(degrees)} 26 26)`}
            className={styles.line}
            strokeWidth="2.2"
          />
        ))}
        <circle cx="26" cy="26" r="2.6" className={styles.dot} />
      </g>
    ),
  },
  person: {
    night: false,
    shapes: (
      <g className={styles.ground}>
        <path d="M12 26 H40" className={styles.line} strokeWidth="2.6" />
        <circle cx="26" cy="26" r="4" className={styles.dot} />
      </g>
    ),
  },
  polity: {
    night: false,
    shapes: (
      <g className={styles.ground}>
        <path
          d="M17 38 V27 C17 20 22 16 26 11 C30 16 35 20 35 27 V38"
          className={styles.line}
          strokeWidth="2.4"
        />
        <path d="M12 38 H40" className={styles.line} strokeWidth="2.4" />
        <path
          d="M23 38 V30 C23 27.5 24.5 26 26 24.5 C27.5 26 29 27.5 29 30 V38"
          className={styles.line}
          strokeWidth="2"
        />
      </g>
    ),
  },
  group: {
    night: false,
    shapes: (
      <g className={styles.ground}>
        {(
          [
            [26, 19.5],
            [19.5, 30.5],
            [32.5, 30.5],
          ] as const
        ).map(([cx, cy]) => (
          <circle
            key={`${String(cx)} ${String(cy)}`}
            cx={cx}
            cy={cy}
            r="7.5"
            className={styles.line}
            strokeWidth="2.2"
          />
        ))}
      </g>
    ),
  },
};

/**
 * The avatar of a life (M76): a round plate with a shape that says what kind of life it is
 * (`avatarKindOf`). The plate is the pigment its id picks, except for a prophet's, which is
 * always the night plate. Decoration only, so it is hidden from readers of the page. The page
 * that places it sets the size (`--glyph-size`); a card is 52px.
 */
export function LifeGlyph({
  id,
  entityType,
  honorificKey,
}: {
  readonly id: string;
  readonly entityType: EntityType;
  readonly honorificKey: string | null;
}) {
  const avatar = AVATARS[avatarKindOf(entityType, honorificKey)];
  return (
    <svg
      viewBox="0 0 52 52"
      className={[styles.glyph, avatar.night ? styles.night : toneOf(id)].join(' ')}
      aria-hidden="true"
    >
      <circle cx="26" cy="26" r="26" className={styles.plate} />
      {avatar.shapes}
    </svg>
  );
}
