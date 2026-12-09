'use client';

import { useId } from 'react';

import { avatarChoicesOf, avatarKindOf } from '@/shared/conventions';
import type { AvatarKey } from '@/shared/conventions';
import { fillTemplate } from '@/shared/helpers';
import type { EntityType } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './avatar-picker.module.css';
import { LifeGlyph } from './life-glyph';

const text = strings.author.entity.editor.avatar;

/**
 * The avatars a life's kind can have, drawn at 36px, each a radio button named for its avatar
 * (M82). The kind comes from the entity type and honorific the editor passes, so the choices
 * follow them as the author changes either. `value` is the chosen key, or `''` for the kind's
 * default (the first choice, which is never stored). `dropped` is a choice that was removed
 * because it no longer fits the kind. A kind with one avatar shows it, disabled.
 */
export function AvatarPicker({
  id,
  entityType,
  honorificKey,
  value,
  dropped,
  onChange,
}: {
  /** The life's id: its default avatars take their pigment from it. */
  readonly id: string;
  readonly entityType: EntityType;
  readonly honorificKey: string | null;
  readonly value: string;
  readonly dropped: string | null;
  /** The chosen key, or `''` for the default. */
  readonly onChange: (avatarKey: string) => void;
}) {
  const group = useId();
  const choices = avatarChoicesOf(avatarKindOf(entityType, honorificKey));
  const [fallback] = choices;
  const chosen = choices.find((choice) => choice === value) ?? fallback;
  const single = choices.length === 1;

  return (
    <fieldset className={styles.picker}>
      <legend className={styles.legend}>{text.legend}</legend>
      <div className={styles.choices}>
        {choices.map((choice: AvatarKey) => (
          <label key={choice} className={styles.choice}>
            <input
              type="radio"
              name={group}
              value={choice}
              checked={choice === chosen}
              disabled={single}
              onChange={() => {
                onChange(choice === fallback ? '' : choice);
              }}
            />
            <span className={styles.glyph}>
              <LifeGlyph
                id={id}
                entityType={entityType}
                honorificKey={honorificKey}
                avatarKey={choice}
              />
            </span>
            <span>{text.names[choice]}</span>
          </label>
        ))}
      </div>
      <span className={styles.note}>{single ? text.setByKind : text.note}</span>
      {dropped !== null && (
        <span role="status" className={styles.note}>
          {fillTemplate(text.dropped, {
            avatar: Object.entries(text.names).find(([key]) => key === dropped)?.[1] ?? dropped,
          })}
        </span>
      )}
    </fieldset>
  );
}
