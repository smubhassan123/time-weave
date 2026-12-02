'use client';

import Link from 'next/link';

import { ArabicText } from '@/client/components/arabic-text';
import { containsArabicScript, entityTypeConventions, nameTexts } from '@/shared/conventions';
import { fillTemplate } from '@/shared/helpers';
import type { CheckResponse, SimilarEntityCandidate } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './aside.module.css';
import { entityRoute } from './author-routes';
import { CheckCard } from './check-card';
import { findPossibleDuplicates } from './duplicates';
import type { EntityForm } from './entity-form';
import { namesPayload } from './name-parts';

const text = strings.author.entity.editor.aside;
const stateText = strings.author.entity.list;

/**
 * W14's aside: how the workspace checks out, every name form readers can find the entity by,
 * and the entities with a similar name (plan 7.1; merging is never done for the author).
 */
export function EntityAside({
  form,
  entityId,
  others,
  check,
}: {
  readonly form: EntityForm;
  readonly entityId: string;
  readonly others: readonly SimilarEntityCandidate[];
  readonly check: CheckResponse | null;
}) {
  const displayName = form.names.english.trim();
  const names = namesPayload(form.names, form.entityType);
  const forms = displayName === '' ? [] : nameTexts(displayName, form.aliases, names);
  const duplicates = findPossibleDuplicates(
    {
      id: entityId,
      entityType: form.entityType,
      displayName,
      aliases: form.aliases,
      names,
    },
    others,
  );
  const kind = entityTypeConventions[form.entityType].label.toLowerCase();

  return (
    <aside className={styles.aside}>
      <CheckCard check={check} />
      <section className={styles.card}>
        <h2 className={styles.title}>{fillTemplate(text.find.heading, { kind })}</h2>
        {forms.length === 0 ? (
          <p className={styles.note}>{text.find.empty}</p>
        ) : (
          <ul className={styles.forms}>
            {forms.map((name) => (
              <li key={name}>
                {containsArabicScript(name) ? <ArabicText>{name}</ArabicText> : name}
              </li>
            ))}
          </ul>
        )}
      </section>
      {duplicates.length > 0 && (
        <section className={styles.card}>
          <h2 className={styles.title}>{text.duplicates.heading}</h2>
          {duplicates.map((other) => (
            <div key={other.id} className={styles.duplicate}>
              <p className={styles.body}>
                {fillTemplate(text.duplicates.body, {
                  name: other.displayName,
                  state: stateText[other.readiness].toLowerCase(),
                })}
              </p>
              <Link href={entityRoute(other.id)} className={styles.linkButton}>
                {text.duplicates.open}
              </Link>
            </div>
          ))}
        </section>
      )}
    </aside>
  );
}
