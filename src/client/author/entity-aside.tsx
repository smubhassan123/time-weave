'use client';

import Link from 'next/link';

import { ArabicText } from '@/client/components/arabic-text';
import { containsArabicScript, entityTypeConventions, nameTexts } from '@/shared/conventions';
import { fillTemplate, plural } from '@/shared/helpers';
import type { CheckResponse, SimilarEntityCandidate } from '@/shared/model';
import { strings } from '@/shared/strings';

import { entityRoute } from './author-routes';
import { findPossibleDuplicates } from './duplicates';
import styles from './entity-aside.module.css';
import type { EntityForm } from './entity-form';
import { namesPayload } from './name-parts';

const text = strings.author.entity.editor.aside;
const stateText = strings.author.entity.list;

/** The most findings listed in the aside; the rest are counted. */
const MAX_LISTED = 5;

function CheckCard({ check }: { readonly check: CheckResponse | null }) {
  if (check === null) {
    return (
      <section className={styles.card}>
        <p className={styles.body}>{text.check.notChecked}</p>
      </section>
    );
  }
  const findings =
    check.status === 'contradiction'
      ? check.contradictions.map((item) => item.message)
      : check.problems.map((item) => item.message);
  return (
    <section className={styles.card} aria-label={strings.author.shell.check.label}>
      <p className={check.status === 'consistent' ? styles.good : styles.warning}>
        {text.check[check.status]}
      </p>
      {findings.length > 0 && (
        <ul className={styles.findings}>
          {findings.slice(0, MAX_LISTED).map((message, index) => (
            <li key={index}>{message}</li>
          ))}
        </ul>
      )}
      {findings.length > MAX_LISTED && (
        <p className={styles.note}>
          {fillTemplate(text.check.more, { count: findings.length - MAX_LISTED })}
        </p>
      )}
      {check.pendingRuleIds.length > 0 && (
        <p className={styles.note}>{plural(check.pendingRuleIds.length, text.check.pending)}</p>
      )}
    </section>
  );
}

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
