import Link from 'next/link';
import type { ReactNode } from 'react';

import { fillTemplate } from '@/shared/helpers';
import type { EntityType } from '@/shared/model';
import { strings } from '@/shared/strings';

import { LifeGlyph } from '../life-glyph';

import { PIGMENTS } from './layout';
import styles from './life-chips.module.css';
import { Name } from './weave-names';
import type { WeaveLifeView } from './weave-names';

const text = strings.weave;

export type ChipLife = Pick<
  WeaveLifeView,
  'id' | 'name' | 'arabic' | 'honorific' | 'readHref' | 'removeHref'
> & {
  /** What picks the life's avatar (`LifeGlyph`); a life that has it shows the avatar in place of the dot. */
  readonly avatar?: {
    readonly entityType: EntityType;
    readonly honorificKey: string | null;
    readonly avatarKey: string | null;
  };
};

/**
 * The lives of a weave as chips (the weave's toolbar and weave v2's): a dot in the life's pigment
 * (weave v2's lives carry `avatar` instead: the life's avatar, ringed in the pigment), its name
 * linking to where it is read, and × when the weave can do without it, then `add`, the way to add
 * another. The list scrolls sideways when there are more than fit, so a toolbar stays one row; the
 * toolbar sets how much room it has through `className`.
 */
export function LifeChips({
  lives,
  add,
  className,
}: {
  readonly lives: readonly ChipLife[];
  readonly add: ReactNode;
  readonly className: string | undefined;
}) {
  return (
    <ul className={[styles.lives, className].join(' ')} aria-label={text.livesLabel}>
      {lives.map((life, index) => {
        const pigment = `var(--thread-${String((index % PIGMENTS) + 1)})`;
        return (
          <li
            key={life.id}
            className={[styles.chip, life.avatar ? styles.withAvatar : ''].join(' ')}
          >
            {life.avatar === undefined ? (
              <span className={styles.dot} aria-hidden="true" style={{ background: pigment }} />
            ) : (
              <span className={styles.avatar} style={{ boxShadow: `0 0 0 2px ${pigment}` }}>
                <LifeGlyph id={life.id} {...life.avatar} />
              </span>
            )}
            <Link href={life.readHref} className={styles.name}>
              <Name life={life} />
            </Link>
            {life.removeHref === null ? null : (
              <Link
                href={life.removeHref}
                className={styles.remove}
                aria-label={fillTemplate(text.lane.removeLabel, { name: life.name })}
              >
                {text.lane.removeMark}
              </Link>
            )}
          </li>
        );
      })}
      <li className={styles.add}>{add}</li>
    </ul>
  );
}
