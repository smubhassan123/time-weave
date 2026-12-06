'use client';

import Link from 'next/link';

import { ArabicText } from '@/client/components/arabic-text';
import { containsArabicScript, entityTypeConventions, nameTexts } from '@/shared/conventions';
import { fillTemplate } from '@/shared/helpers';
import type { CheckResponse, SimilarEntityCandidate } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArchiveControl } from './archive-control';
import styles from './aside.module.css';
import { entityRoute } from './author-routes';
import { BoundsDates } from './bounds-words';
import { CheckCard } from './check-card';
import { DeleteControl } from './delete-control';
import { findPossibleDuplicates } from './duplicates';
import type { EntityForm } from './entity-form';
import { ownRuleIds } from './lifespan-rules';
import { namesPayload } from './name-parts';
import { useBounds } from './use-bounds';

const text = strings.author.entity.editor.aside;
const stateText = strings.author.entity.list;

/**
 * W14's aside: how the workspace checks out, every name form readers can find the entity by,
 * and the entities with a similar name (plan 7.1; merging is never done for the author).
 */
export function EntityAside({
  form,
  entityId,
  lifespanEventId,
  others,
  check,
  canArchive,
}: {
  readonly form: EntityForm;
  readonly entityId: string;
  /** The entity's lifespan event once it is saved; `null` for a new entity, which has no dates to show. */
  readonly lifespanEventId: string | null;
  readonly others: readonly SimilarEntityCandidate[];
  readonly check: CheckResponse | null;
  /** The entity is saved and nothing is waiting to be saved. */
  readonly canArchive: boolean;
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
  // Asked again after every save, which is when the check changes.
  const bounds = useBounds(lifespanEventId, null, check);
  const kind = entityTypeConventions[form.entityType].label.toLowerCase();

  return (
    <aside className={styles.aside}>
      <CheckCard check={check} />
      {bounds !== null && (
        <section className={styles.card}>
          <h2 className={styles.title}>{strings.author.bounds.lifespan}</h2>
          <p className={styles.body}>
            <BoundsDates bounds={bounds} />
          </p>
        </section>
      )}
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
      {lifespanEventId !== null && (
        <>
          <ArchiveControl
            entityId={entityId}
            name={displayName}
            others={others}
            ownRules={ownRuleIds(form.rules, lifespanEventId)}
            canArchive={canArchive}
          />
          <DeleteControl entityId={entityId} name={displayName} canDelete={canArchive} />
        </>
      )}
    </aside>
  );
}
